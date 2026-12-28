-- Sign-ups are closed until launch (Dec 28). The website is public, the app isn't open yet: nobody can make a new
-- account except emails the team has let in by hand (admin → "let them in", which already holds the app-review test
-- account). People who already have an account sign in as before. Anyone else with an RPI or NYU email is sent to
-- that school's waitlist, the same as a school rally isn't at yet. An admin flips it open from the admin screen.
create table if not exists public.launch_gate (
  id boolean primary key default true check (id),
  signups_open boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid);
insert into public.launch_gate (id, signups_open) values (true, false) on conflict (id) do nothing;
alter table public.launch_gate enable row level security;   -- read and changed through the functions below only

create or replace function public.signups_open() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select signups_open from public.launch_gate limit 1), false) $$;
revoke all on function public.signups_open() from public;
grant execute on function public.signups_open() to anon, authenticated;

create or replace function public.admin_signups_set(open_ boolean) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.launch_gate set signups_open = coalesce(open_, false), updated_at = now(), updated_by = auth.uid();
  return public.signups_open();
end $$;
revoke all on function public.admin_signups_set(boolean) from anon, public;
grant execute on function public.admin_signups_set(boolean) to authenticated;

-- the real lock: the database refuses to create the account
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dom text := lower(split_part(new.email, '@', 2));
  sch uuid;
  listed boolean := false;
begin
  select school_id into sch from public.review_accounts where email = lower(new.email);
  listed := sch is not null;
  if sch is null then
    select id into sch from public.schools where dom = any (email_domains) limit 1;
  end if;
  if sch is null then raise exception 'not a school email'; end if;
  if not listed and not public.signups_open() then raise exception 'rally isn''t open yet'; end if;
  insert into public.profiles (id, school_id, school_email) values (new.id, sch, lower(new.email))
  on conflict (id) do nothing;
  return new;
end $$;

-- what the sign-in and join pages ask first: while closed, a new person at a school we run goes to its waitlist
create or replace function public.email_check(e text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare dom text := public.email_domain_of(e); m public.edu_domains; k text; n int; em text := lower(btrim(e)); sname text;
begin
  if dom = '' or position('.' in dom) = 0 then return jsonb_build_object('state', 'other'); end if;
  if exists (select 1 from public.review_accounts where email = em) then return jsonb_build_object('state', 'open'); end if;
  select s.name into sname from public.schools s where dom = any (s.email_domains) limit 1;
  if sname is not null then
    if public.signups_open() or exists (select 1 from public.profiles p where p.school_email = em and p.deleted_at is null) then
      return jsonb_build_object('state', 'open');
    end if;
    m := public.edu_match(dom);
    k := coalesce(m.school_key, dom);
    select count(*) into n from public.waitlist where school_key = k;
    return jsonb_build_object('state', 'waitlist', 'key', k, 'name', coalesce(m.name, sname), 'count', n,
      'joined', exists (select 1 from public.waitlist where email = em), 'closed', true);
  end if;
  m := public.edu_match(dom);
  if m.domain is null and dom not like '%.edu' then return jsonb_build_object('state', 'other'); end if;
  -- a school we already run, reached through one of its other domains (alum.rpi.edu): let the normal sign-in decide
  if m.domain is not null and exists (select 1 from public.schools s, public.edu_domains d where d.school_key = m.school_key and d.domain = any (s.email_domains)) then
    return jsonb_build_object('state', 'other');
  end if;
  k := coalesce(m.school_key, regexp_replace(dom, '^.*\.([^.]+\.edu)$', '\1'));
  select count(*) into n from public.waitlist where school_key = k;
  return jsonb_build_object('state', 'waitlist', 'key', k, 'name', m.name, 'count', n,
    'joined', exists (select 1 from public.waitlist where email = em));
end $$;
