-- Club officers with a claim link can join before launch (Dec 29). Sign-ups are closed, so an officer who opened a
-- claim link was sent to the waitlist and couldn't claim. Now:
--  1. a valid claim link is a pass: one new account, with an email from that club's school, even while closed.
--     Only through the link (the code travels with the sign-up), and one account per link.
--  2. that account is "early": until sign-ups open it can only work on its own club page and add that club's events.
--     The app shows "opens in january" everywhere else; the database also refuses its posts, tasks and other events.
--  3. the moment an admin opens sign-ups, early accounts are ordinary accounts. Nothing to migrate.
alter table public.org_claim_links
  add column if not exists signup_user uuid,          -- the account made with this link's pass
  add column if not exists signup_email text,
  add column if not exists signup_at timestamptz;
alter table public.profiles add column if not exists early boolean not null default false;

/** Is this link a pass for this email right now? Returns the club's school, or null. A pass is an unused, unexpired,
 *  unrevoked link to a still-unclaimed club, an email at that club's school, and nobody else already in on it (an
 *  earlier attempt that never signed in, a typo'd address, doesn't count). */
create or replace function public.claim_pass(code_ text, email_ text) returns uuid language sql stable security definer set search_path = public as $$
  select o.school_id
  from public.org_claim_links l join public.orgs o on o.id = l.org_id join public.schools s on s.id = o.school_id
  where code_ is not null and l.code = code_ and l.used_at is null and l.revoked_at is null and l.expires_at > now() and o.unclaimed
    and lower(split_part(email_, '@', 2)) = any (s.email_domains)
    and (l.signup_user is null or lower(l.signup_email) = lower(btrim(email_))
         or not exists (select 1 from auth.users u where u.id = l.signup_user and u.last_sign_in_at is not null))
  limit 1 $$;
revoke all on function public.claim_pass(text, text) from anon, authenticated, public;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dom text := lower(split_part(new.email, '@', 2));
  sch uuid;
  listed boolean := false;
  claim text := nullif(new.raw_user_meta_data ->> 'claim', '');
  early_ boolean := false;
begin
  select school_id into sch from public.review_accounts where email = lower(new.email);
  listed := sch is not null;
  if sch is null then
    select id into sch from public.schools where dom = any (email_domains) limit 1;
  end if;
  if sch is null then raise exception 'not a school email'; end if;
  if not listed and not public.signups_open() then
    -- closed: the only way in is a claim link's pass, for that club's school
    if public.claim_pass(claim, new.email) is distinct from sch then raise exception 'rally isn''t open yet'; end if;
    update public.org_claim_links set signup_user = new.id, signup_email = lower(new.email), signup_at = now() where code = claim;
    early_ := true;
  end if;
  insert into public.profiles (id, school_id, school_email, early) values (new.id, sch, lower(new.email), early_)
  on conflict (id) do nothing;
  return new;
end $$;

-- the sign-in and join pages pass the claim code they're holding, so an officer isn't sent to the waitlist
drop function if exists public.email_check(text);
create or replace function public.email_check(e text, claim text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare dom text := public.email_domain_of(e); m public.edu_domains; k text; n int; em text := lower(btrim(e)); sname text; sshort text;
begin
  if dom = '' or position('.' in dom) = 0 then return jsonb_build_object('state', 'other'); end if;
  if exists (select 1 from public.review_accounts where email = em) then return jsonb_build_object('state', 'open'); end if;
  select s.name, s.short_name into sname, sshort from public.schools s where dom = any (s.email_domains) limit 1;
  if sname is not null then
    if public.signups_open() or exists (select 1 from public.profiles p where p.school_email = em and p.deleted_at is null)
       or public.claim_pass(claim, em) is not null then
      return jsonb_build_object('state', 'open');
    end if;
    m := public.edu_match(dom);
    k := coalesce(m.school_key, dom);
    select count(*) into n from public.waitlist where school_key = k;
    return jsonb_build_object('state', 'waitlist', 'key', k, 'name', coalesce(m.name, sname), 'count', n,
      'joined', exists (select 1 from public.waitlist where email = em), 'closed', true, 'short', sshort);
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

revoke all on function public.email_check(text, text) from public;
grant execute on function public.email_check(text, text) to anon, authenticated;

/** early and not open yet */
create or replace function public.is_limited() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select early from public.profiles where id = auth.uid()), false) and not public.signups_open() $$;
grant execute on function public.is_limited() to authenticated;

/** what the app asks on start: am I limited, and which clubs do I run */
create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('limited', public.is_limited(),
    'orgs', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by m.joined_at), '[]'::jsonb)
             from public.org_members m join public.orgs o on o.id = m.org_id
             where m.user_id = auth.uid() and m.role in ('owner', 'officer') and m.status = 'active')) $$;
revoke all on function public.my_access() from anon, public;
grant execute on function public.my_access() to authenticated;

-- the database side of "only your club page and its events" for an early account
create or replace function public.early_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('rally.bypass', true), '') = 'on' or not public.is_limited() then return new; end if;
  if tg_table_name = 'events' and new.org_id is not null and public.is_org_officer(new.org_id) then return new; end if;
  raise exception 'rally opens in january. until then you can set up your club''s page and its events';
end $$;
drop trigger if exists early_guard on public.posts;
create trigger early_guard before insert on public.posts for each row execute function public.early_guard();
drop trigger if exists early_guard on public.tasks;
create trigger early_guard before insert on public.tasks for each row execute function public.early_guard();
drop trigger if exists early_guard on public.events;
create trigger early_guard before insert on public.events for each row execute function public.early_guard();
