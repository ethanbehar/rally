-- Teams inside an org, and titles for anyone.
-- A team is a named set of an org's members with a lead and (if wanted) its own channel: "mechanical", "software",
-- "outreach". It's lighter than making each one its own org. Officers make and change teams; a team's lead can change
-- who's on their own team. Titles ("treasurer", "project lead", "committee member") are labels only: no extra powers.

create table if not exists public.org_teams (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 40),
  lead_id    uuid references public.profiles (id) on delete set null,
  thread_id  uuid references public.threads (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);
create table if not exists public.org_team_members (
  team_id uuid not null references public.org_teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (team_id, user_id)
);
alter table public.org_teams enable row level security;
alter table public.org_team_members enable row level security;   -- read and written through the functions below
alter table public.threads add column if not exists team_id uuid references public.org_teams (id) on delete set null;

-- everything else in rally adds a new member to every chat of the org. a team's chat is the exception: only the
-- team and the org's officers belong in it, so anyone else being added is quietly skipped.
create or replace function public.team_thread_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare t uuid; o uuid;
begin
  select team_id, org_id into t, o from threads where id = new.thread_id;
  if t is null then return new; end if;
  if exists (select 1 from org_team_members where team_id = t and user_id = new.user_id) then return new; end if;
  if exists (select 1 from org_teams where id = t and lead_id = new.user_id) then return new; end if;
  if exists (select 1 from org_members where org_id = o and user_id = new.user_id and status = 'active' and role <> 'member') then return new; end if;
  return null;
end $$;
drop trigger if exists team_thread_guard on public.thread_members;
create trigger team_thread_guard before insert on public.thread_members for each row execute function public.team_thread_guard();

-- leaving the org (or being removed) takes you off its teams
create or replace function public.org_member_left_teams() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from org_team_members m using org_teams t where t.id = m.team_id and t.org_id = old.org_id and m.user_id = old.user_id;
  update org_teams set lead_id = null where org_id = old.org_id and lead_id = old.user_id;
  return old;
end $$;
drop trigger if exists org_member_left_teams on public.org_members;
create trigger org_member_left_teams after delete on public.org_members for each row execute function public.org_member_left_teams();

-- an org's teams, for anyone who can open the org: who leads each and who's on it
create or replace function public.org_teams(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'thread_id', t.thread_id,
    'lead', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) from profiles p where p.id = t.lead_id),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) order by p.full_name)
                           from org_team_members m join profiles p on p.id = m.user_id where m.team_id = t.id), '[]'::jsonb)
  ) order by t.created_at), '[]'::jsonb)
  from org_teams t where t.org_id = o and exists (select 1 from orgs g where g.id = o and g.school_id = public.my_school())
$$;

-- make a team or change one. officers can do everything; the team's lead can change its members.
create or replace function public.org_team_save(o uuid, t uuid, nm text, lead uuid, ids uuid[], chat boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare x org_teams; off boolean := public.is_org_officer(o); th uuid; keep uuid[];
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if t is not null then
    select * into x from org_teams where id = t and org_id = o;
    if x.id is null then raise exception 'that team is gone'; end if;
  end if;
  if not off and not (x.id is not null and x.lead_id = auth.uid()) then raise exception 'officers and the team''s lead only'; end if;
  nm := trim(regexp_replace(coalesce(nm, ''), '\s+', ' ', 'g'));
  -- only people who are actually in the org
  keep := array(select m.user_id from org_members m where m.org_id = o and m.status = 'active' and m.user_id = any (coalesce(ids, '{}')));
  if lead is not null and not exists (select 1 from org_members where org_id = o and user_id = lead and status = 'active') then lead := null; end if;
  if x.id is null then
    if char_length(nm) < 2 then raise exception 'give the team a name'; end if;
    if (select count(*) from org_teams where org_id = o) >= 20 then raise exception 'that''s the most teams an org can have'; end if;
    if exists (select 1 from org_teams where org_id = o and lower(name) = lower(nm)) then raise exception 'there''s already a team called that'; end if;
    insert into org_teams (org_id, name, lead_id) values (o, nm, lead) returning * into x;
  elsif off then
    if char_length(nm) >= 2 and lower(nm) <> lower(x.name) then
      if exists (select 1 from org_teams where org_id = o and lower(name) = lower(nm) and id <> x.id) then raise exception 'there''s already a team called that'; end if;
      update org_teams set name = nm where id = x.id;
      update threads set name = lower(replace(nm, ' ', '-')) where id = x.thread_id;
    end if;
    update org_teams set lead_id = lead where id = x.id;
    x.lead_id := lead;
  end if;
  if x.lead_id is not null and not (x.lead_id = any (keep)) then keep := keep || x.lead_id; end if;
  delete from org_team_members where team_id = x.id and not (user_id = any (keep));
  insert into org_team_members (team_id, user_id) select x.id, unnest(keep) on conflict do nothing;
  -- its chat
  th := x.thread_id;
  if th is null and chat and off then
    perform set_config('rally.bypass', 'on', true);
    insert into threads (school_id, kind, org_id, name, created_by, team_id)
    select g.school_id, 'org_channel', o, lower(replace(coalesce(nullif(nm, ''), x.name), ' ', '-')), auth.uid(), x.id from orgs g where g.id = o
    returning id into th;
    update org_teams set thread_id = th where id = x.id;
  end if;
  if th is not null then
    delete from thread_members tm where tm.thread_id = th and not (tm.user_id = any (keep))
      and not exists (select 1 from org_members m where m.org_id = o and m.user_id = tm.user_id and m.status = 'active' and m.role <> 'member');
    insert into thread_members (thread_id, user_id) select th, unnest(keep) on conflict do nothing;
    insert into thread_members (thread_id, user_id) select th, m.user_id from org_members m where m.org_id = o and m.status = 'active' and m.role <> 'member' on conflict do nothing;
  end if;
  return x.id;
end $$;

create or replace function public.org_team_delete(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare x org_teams;
begin
  select * into x from org_teams where id = t;
  if x.id is null then return; end if;
  if not public.is_org_officer(x.org_id) then raise exception 'officers only'; end if;
  perform set_config('rally.bypass', 'on', true);
  delete from org_teams where id = t;
  if x.thread_id is not null then delete from threads where id = x.thread_id; end if;
end $$;

-- a title for anyone in the org, or none. a label only.
create or replace function public.set_member_title(o uuid, uid uuid, title_ text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  update org_members set title = nullif(left(trim(lower(coalesce(title_, ''))), 40), '') where org_id = o and user_id = uid;
end $$;

revoke execute on function public.org_teams(uuid), public.org_team_save(uuid, uuid, text, uuid, uuid[], boolean), public.org_team_delete(uuid), public.set_member_title(uuid, uuid, text) from anon, public;
grant execute on function public.org_teams(uuid), public.org_team_save(uuid, uuid, text, uuid, uuid[], boolean), public.org_team_delete(uuid), public.set_member_title(uuid, uuid, text) to authenticated;
