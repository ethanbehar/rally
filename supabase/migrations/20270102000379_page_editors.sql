-- Adding somebody who can change a club's page, in one step. Until now they had to join first and be made an officer after. They're asked,
-- and become an officer when they say yes (or when they sign up, if it's an email nobody has an account for).
create table if not exists public.officer_asks (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade, email text, asked_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(),
  check (user_id is not null or email is not null));
create unique index if not exists officer_asks_user on public.officer_asks (org_id, user_id) where user_id is not null;
create unique index if not exists officer_asks_mail on public.officer_asks (org_id, email) where user_id is null;
create index if not exists officer_asks_who on public.officer_asks (user_id);
alter table public.officer_asks enable row level security;
revoke all on public.officer_asks from anon, authenticated;

create or replace function public.org_editors(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return (select coalesce(jsonb_agg(x.j order by x.n, x.at), '[]'::jsonb) from (
    select case m.role when 'owner' then 0 else 1 end as n, m.joined_at as at, jsonb_build_object('id', p.id, 'email', null, 'name', p.full_name, 'avatar_path', p.avatar_path, 'role', coalesce(m.title, case m.role when 'owner' then 'president' else 'officer' end), 'owner', m.role = 'owner', 'waiting', false, 'me', p.id = auth.uid()) as j
      from org_members m join profiles p on p.id = m.user_id where m.org_id = o and m.status = 'active' and m.role <> 'member'
    union all
    select 2, a.created_at, jsonb_build_object('id', p.id, 'email', a.email, 'name', coalesce(nullif(p.full_name, ''), a.email, p.school_email), 'avatar_path', p.avatar_path, 'role', null, 'owner', false, 'waiting', true, 'me', false,
        'needs_check', exists (select 1 from org_members m where m.org_id = o and m.user_id = a.user_id and m.status = 'active'))
      from officer_asks a left join profiles p on p.id = a.user_id where a.org_id = o) x);
end $$;

/** says 'added' (they were in the club already), 'asked' (on rally, has to say yes), 'check' (in the club, needs the verified check first) or 'emailed' */
create or replace function public.org_editor_add(o uuid, u uuid default null, mail text default null) returns text language plpgsql security definer set search_path = public as $$
declare g orgs; m text := lower(btrim(coalesce(mail, ''))); who uuid := u; r jsonb; mem org_members;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  select * into g from orgs where id = o;
  if who is null then
    if m !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'that doesn''t look like an email'; end if;
    select id into who from profiles where lower(school_email) = m and school_id = g.school_id and deleted_at is null;
  end if;
  if (select count(*) from officer_asks where org_id = o) >= 30 then raise exception 'that''s 30 people waiting already'; end if;
  if who is null then
    r := public.org_invite_emails(o, array[m]);
    if (r ->> 'waiting')::int = 0 then raise exception 'use their school email'; end if;
    insert into officer_asks (org_id, email, asked_by) values (o, m, auth.uid()) on conflict do nothing;
    return 'emailed';
  end if;
  if not exists (select 1 from profiles where id = who and school_id = g.school_id and deleted_at is null) or public.is_blocked_between(auth.uid(), who) then raise exception 'that person isn''t here'; end if;
  select * into mem from org_members where org_id = o and user_id = who;
  if mem.status = 'active' then
    if mem.role <> 'member' then raise exception 'they can already change it'; end if;
    if public.is_verified(who) then perform public.set_member(o, who, 'officer'); return 'added'; end if;
    -- officers need the verified check. it happens by itself the moment they have it
    insert into officer_asks (org_id, user_id, asked_by) values (o, who, auth.uid()) on conflict do nothing;
    if found then perform public.notify(who, 'org_invite', 'help run ' || g.name || '?', '/verify', 'get the verified check and you''re an officer: you can change its page and post as it'); end if;
    return 'check';
  end if;
  insert into officer_asks (org_id, user_id, asked_by) values (o, who, auth.uid()) on conflict do nothing;
  if not found then return 'asked'; end if;
  insert into org_members (org_id, user_id, status) values (o, who, 'invited') on conflict (org_id, user_id) do update set status = 'invited' where org_members.status <> 'active';
  perform public.notify(who, 'org_invite', 'help run ' || g.name || '?', '/org/' || o, 'say yes and you''re an officer: you can change its page and post as it');
  return 'asked';
end $$;

/** they can't change it anymore (still a member), or the ask is taken back */
create or replace function public.org_editor_remove(o uuid, u uuid default null, mail text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if u is null then
    delete from officer_asks where org_id = o and user_id is null and email = lower(btrim(coalesce(mail, '')));
    delete from org_email_invites where org_id = o and joined_at is null and email = lower(btrim(coalesce(mail, '')));
    return;
  end if;
  if exists (select 1 from org_members where org_id = o and user_id = u and role = 'owner') then raise exception 'whoever owns it hands it over first'; end if;
  delete from officer_asks where org_id = o and user_id = u;
  if exists (select 1 from org_members where org_id = o and user_id = u and status = 'active' and role = 'officer') then perform public.set_member(o, u, 'member');
  else delete from org_members where org_id = o and user_id = u and status = 'invited'; end if;
end $$;

create or replace function public.officer_ask_grant(ask uuid, who uuid) returns void language plpgsql security definer set search_path = public as $$
declare a officer_asks;
begin
  delete from officer_asks where id = ask returning * into a;
  if a.id is null then return; end if;
  update org_members set role = 'officer' where org_id = a.org_id and user_id = who and role = 'member' and status = 'active';
  insert into thread_members (thread_id, user_id) select t.id, who from threads t where t.org_id = a.org_id on conflict do nothing;
end $$;
revoke all on function public.officer_ask_grant(uuid, uuid) from public, anon, authenticated;

/* they got the verified check: every club waiting on it has them as an officer */
create or replace function public.officer_ask_checked() returns trigger language plpgsql security definer set search_path = public as $$
declare a record;
begin
  for a in select x.id, g.name, g.id as org from officer_asks x join org_members m on m.org_id = x.org_id and m.user_id = new.id and m.status = 'active' join orgs g on g.id = x.org_id where x.user_id = new.id loop
    perform public.officer_ask_grant(a.id, new.id);
    perform public.notify(new.id, 'org_invite', 'you''re an officer of ' || a.name, '/org/' || a.org, 'you can change its page and post as it');
  end loop;
  return null;
end $$;
revoke all on function public.officer_ask_checked() from public, anon, authenticated;
drop trigger if exists officer_ask_checked on public.profiles;
create trigger officer_ask_checked after update of verified on public.profiles for each row when (new.verified and not coalesce(old.verified, false)) execute function public.officer_ask_checked();

/* they said yes: they come in as an officer */
create or replace function public.officer_ask_met() returns trigger language plpgsql security definer set search_path = public as $$
declare a officer_asks;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then return null; end if;
  select x.* into a from officer_asks x where x.org_id = new.org_id and (x.user_id = new.user_id or (x.user_id is null and x.email = (select lower(school_email) from profiles where id = new.user_id))) limit 1;
  if a.id is null then return null; end if;
  if new.role <> 'member' then delete from officer_asks where id = a.id; return null; end if;
  if public.is_verified(new.user_id) then perform public.officer_ask_grant(a.id, new.user_id);
  else
    update officer_asks set user_id = new.user_id where id = a.id;   -- kept until they have the verified check
    perform public.notify(new.user_id, 'org_invite', 'one more step to help run ' || (select name from orgs where id = new.org_id), '/verify', 'officers need the verified check. once you have it you can change the page');
  end if;
  return null;
end $$;
drop trigger if exists officer_ask_met on public.org_members;
create trigger officer_ask_met after insert or update of status on public.org_members for each row execute function public.officer_ask_met();

/** the rally team: where a page's claim stands, from anywhere the page is open */
create or replace function public.admin_page_claim(kind text, page uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  if admin_page_claim.kind = 'club' then return (select jsonb_build_object('claimed', not coalesce(o.unclaimed, false), 'code', l.code, 'expires_at', l.expires_at) from orgs o
    left join lateral (select * from org_claim_links c where c.org_id = o.id and c.used_at is null and c.revoked_at is null and c.expires_at > now() order by c.created_at desc limit 1) l on true where o.id = admin_page_claim.page); end if;
  return (select jsonb_build_object('claimed', d.claimed_by is not null, 'code', l.code, 'expires_at', l.expires_at) from creator_drafts d
    left join lateral (select * from creator_claim_links c where c.draft_id = d.id and c.used_at is null and c.revoked_at is null and c.expires_at > now() order by c.created_at desc limit 1) l on true where d.id = admin_page_claim.page);
end $$;
revoke all on function public.org_editors(uuid), public.org_editor_add(uuid, uuid, text), public.org_editor_remove(uuid, uuid, text), public.admin_page_claim(text, uuid) from public, anon;
revoke all on function public.officer_ask_met() from public, anon, authenticated;
grant execute on function public.org_editors(uuid), public.org_editor_add(uuid, uuid, text), public.org_editor_remove(uuid, uuid, text), public.admin_page_claim(text, uuid) to authenticated;
