-- Club extras from the prototype:
--  1. yearly renewal: an org can ask members to renew each September. On Sept 1, members (not officers) who haven't
--     renewed since Aug 1 go back to following; they get a nudge, and renewing puts them straight back in.
--  2. roles people pick themselves: a team an officer marks "members can pick this" (with its own chat if it has one).
--  3. "when's everyone free?": for a group chat, how many people are free each hour of the week, from the classes
--     and busy times people added. Only counts come back, never whose schedule is whose.
--  4. a door code that changes every 30 seconds, so it can't be texted around (hosts can keep one code for a poster).
--  5. checking someone in from their pass: a pass carries a token that changes every minute; a host who scans it
--     (or opens the link it makes) checks that person in.

-- 1 ----------------------------------------------------------------------------------------------------------
alter table public.orgs add column if not exists renew_yearly boolean not null default false;
alter table public.org_members add column if not exists renewed_at timestamptz;
create table if not exists public.org_lapsed (
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  lapsed_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
alter table public.org_lapsed enable row level security;
drop policy if exists org_lapsed_own on public.org_lapsed;
create policy org_lapsed_own on public.org_lapsed for select to authenticated using (user_id = auth.uid());

create or replace function public.org_renewal_tick() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; cutoff timestamptz := make_timestamptz(extract(year from now())::int, 8, 1, 0, 0, 0, 'America/New_York');
begin
  if extract(month from now()) <> 9 then return 0; end if;
  for r in select m.org_id, m.user_id, g.name from org_members m join orgs g on g.id = m.org_id
           where g.renew_yearly and g.status = 'active' and m.role = 'member' and m.status = 'active' and not coalesce(m.alumni, false)
             and coalesce(m.renewed_at, m.joined_at) < cutoff loop
    delete from thread_members where user_id = r.user_id and thread_id in (select id from threads where org_id = r.org_id);
    delete from org_members where org_id = r.org_id and user_id = r.user_id;
    insert into org_follows (org_id, user_id) values (r.org_id, r.user_id) on conflict do nothing;
    insert into org_lapsed (org_id, user_id) values (r.org_id, r.user_id) on conflict (org_id, user_id) do update set lapsed_at = now();
    perform public.notify(r.user_id, 'org', 'renew your ' || r.name || ' membership', '/org/' || r.org_id, 'a new year · one tap and you''re back in the member chats');
    n := n + 1;
  end loop;
  return n;
end $$;
do $$ begin perform cron.schedule('rally-org-renewal', '20 13 1 9 *', 'select public.org_renewal_tick()'); exception when others then null; end $$;   -- sept 1, morning

create or replace function public.renew_membership(o uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from org_lapsed where org_id = o and user_id = auth.uid()) then raise exception 'nothing to renew'; end if;
  insert into org_members (org_id, user_id, role, status, renewed_at) values (o, auth.uid(), 'member', 'active', now())
  on conflict (org_id, user_id) do update set status = 'active', renewed_at = now();
  insert into thread_members (thread_id, user_id) select id, auth.uid() from threads where org_id = o and not officers_only and team_id is null on conflict do nothing;
  delete from org_lapsed where org_id = o and user_id = auth.uid();
end $$;

create or replace function public.set_org_renewal(o uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o, auth.uid()) then raise exception 'officers only'; end if;
  update orgs set renew_yearly = coalesce(on_, false) where id = o;
  -- everyone in now counts as renewed for this year
  if on_ then update org_members set renewed_at = coalesce(renewed_at, now()) where org_id = o and status = 'active'; end if;
end $$;

-- 2 ----------------------------------------------------------------------------------------------------------
alter table public.org_teams add column if not exists self_join boolean not null default false;

create or replace function public.org_roles_pickable(o uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'chat', t.thread_id is not null,
      'n', (select count(*) from org_team_members m where m.team_id = t.id),
      'mine', exists (select 1 from org_team_members m where m.team_id = t.id and m.user_id = auth.uid())) order by t.name), '[]')
  from org_teams t where t.org_id = o and t.self_join and exists (select 1 from orgs g where g.id = o and g.school_id = public.my_school())
$$;

create or replace function public.org_role_pick(t uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
declare tm org_teams;
begin
  select * into tm from org_teams where id = t;
  if tm.id is null or not tm.self_join then raise exception 'that role isn''t one you can pick'; end if;
  if not exists (select 1 from org_members where org_id = tm.org_id and user_id = auth.uid() and status = 'active') then raise exception 'join the org first'; end if;
  if on_ then
    insert into org_team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;
    if tm.thread_id is not null then insert into thread_members (thread_id, user_id) values (tm.thread_id, auth.uid()) on conflict do nothing; end if;
  else
    delete from org_team_members where team_id = t and user_id = auth.uid();
    if tm.thread_id is not null and tm.lead_id is distinct from auth.uid() then delete from thread_members where thread_id = tm.thread_id and user_id = auth.uid(); end if;
  end if;
end $$;

create or replace function public.org_team_self(t uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer((select org_id from org_teams where id = t), auth.uid()) then raise exception 'officers only'; end if;
  update org_teams set self_join = coalesce(on_, false) where id = t;
end $$;

-- 3 ----------------------------------------------------------------------------------------------------------
-- free[d][h]: day 0 = sunday, hours 8..22 (an hour slot is free if no class or busy time overlaps it)
create or replace function public.thread_free_grid(t uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare people uuid[]; with_sched int; grid jsonb := '[]'; row_ jsonb; d int; h int; n int;
begin
  if not exists (select 1 from thread_members where thread_id = t and user_id = auth.uid()) then raise exception 'not in this chat'; end if;
  select array_agg(user_id) into people from (select user_id from thread_members where thread_id = t limit 80) x;
  select count(distinct user_id) into with_sched from class_blocks where user_id = any (people);
  for d in 0 .. 6 loop
    row_ := '[]';
    for h in 8 .. 22 loop
      select count(*) into n from unnest(people) u
       where exists (select 1 from class_blocks b where b.user_id = u)
         and not exists (select 1 from class_blocks b where b.user_id = u and d = any (b.days) and b.start_min < (h + 1) * 60 and b.end_min > h * 60);
      row_ := row_ || to_jsonb(n);
    end loop;
    grid := grid || jsonb_build_array(row_);
  end loop;
  return jsonb_build_object('people', cardinality(people), 'with_schedule', with_sched, 'first_hour', 8, 'free', grid,
    'mine', exists (select 1 from class_blocks where user_id = auth.uid()));
end $$;

-- 4 ----------------------------------------------------------------------------------------------------------
alter table public.event_checkins add column if not exists secret text not null default encode(gen_random_bytes(12), 'hex');
alter table public.event_checkins add column if not exists rotating boolean not null default true;

create or replace function public.checkin_window_code(sec text, w bigint) returns text language sql immutable as $$
  select lpad(((('x' || substr(md5(sec || ':' || w), 1, 8))::bit(32)::int & 2147483647) % 10000)::text, 4, '0')
$$;
-- the code the host shows right now, and how long it lasts
create or replace function public.checkin_code(e uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare k event_checkins; w bigint := floor(extract(epoch from now()) / 30);
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  select * into k from event_checkins where event_id = e;
  if k.event_id is null then return null; end if;
  if not k.rotating then return jsonb_build_object('code', k.code, 'rotating', false); end if;
  return jsonb_build_object('code', public.checkin_window_code(k.secret, w), 'rotating', true, 'secs', 30 - (floor(extract(epoch from now()))::bigint % 30));
end $$;

create or replace function public.set_checkin_rotating(e uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  update event_checkins set rotating = coalesce(on_, true) where event_id = e;
end $$;

create or replace function public.check_in(e uuid, code text) returns void language plpgsql security definer set search_path = public as $$
declare ev events; k event_checkins; w bigint := floor(extract(epoch from now()) / 30); ok boolean;
begin
  select * into ev from events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if not ev.checkin_open then raise exception 'check-in isn''t open'; end if;
  select * into k from event_checkins where event_id = e;
  -- the code on screen now or just before (people type slowly); a kept code works the whole time
  ok := case when k.rotating then trim(check_in.code) in (public.checkin_window_code(k.secret, w), public.checkin_window_code(k.secret, w - 1)) else k.code = trim(check_in.code) end;
  if not coalesce(ok, false) then raise exception 'that code isn''t right · it changes every 30 seconds, so check the screen'; end if;
  insert into event_rsvps (event_id, user_id, status, checked_in_at) values (e, auth.uid(), 'going', now())
  on conflict (event_id, user_id) do update set status = 'going', checked_in_at = coalesce(event_rsvps.checked_in_at, now());
end $$;

-- 5 ----------------------------------------------------------------------------------------------------------
create table if not exists public.pass_secrets (user_id uuid primary key references public.profiles (id) on delete cascade, secret text not null default encode(gen_random_bytes(16), 'hex'));
alter table public.pass_secrets enable row level security;

create or replace function public.pass_window_token(sec text, w bigint) returns text language sql immutable as $$ select substr(md5(sec || ':pass:' || w), 1, 10) $$;

-- my pass's token, good for this minute (and the one after it's shown)
create or replace function public.pass_token() returns jsonb language plpgsql security definer set search_path = public as $$
declare s text;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into pass_secrets (user_id) values (auth.uid()) on conflict do nothing;
  select secret into s from pass_secrets where user_id = auth.uid();
  return jsonb_build_object('token', public.pass_window_token(s, floor(extract(epoch from now()) / 60)::bigint), 'secs', 60 - (floor(extract(epoch from now()))::bigint % 60));
end $$;

-- events I'm hosting with check-in open, for "check them in" after scanning a pass
create or replace function public.my_open_checkins() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title) order by e.starts_at), '[]')
  from events e where e.checkin_open and e.school_id = public.my_school() and e.starts_at > now() - interval '1 day' and public.is_event_host(e.id)
$$;

create or replace function public.host_check_in(e uuid, u uuid, token text) returns text language plpgsql security definer set search_path = public as $$
declare s text; w bigint := floor(extract(epoch from now()) / 60); nm text;
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  if not exists (select 1 from events where id = e and checkin_open) then raise exception 'open check-in first'; end if;
  select secret into s from pass_secrets where user_id = u;
  if s is null or token not in (public.pass_window_token(s, w), public.pass_window_token(s, w - 1)) then raise exception 'that pass is old · ask them to open it again'; end if;
  if not exists (select 1 from profiles where id = u and school_id = public.my_school() and deleted_at is null) then raise exception 'they''re not at your school'; end if;
  insert into event_rsvps (event_id, user_id, status, checked_in_at) values (e, u, 'going', now())
  on conflict (event_id, user_id) do update set status = 'going', checked_in_at = coalesce(event_rsvps.checked_in_at, now());
  select full_name into nm from profiles where id = u;
  return nm;
end $$;

revoke all on function public.org_renewal_tick(), public.renew_membership(uuid), public.set_org_renewal(uuid, boolean), public.org_roles_pickable(uuid), public.org_role_pick(uuid, boolean),
  public.org_team_self(uuid, boolean), public.thread_free_grid(uuid), public.checkin_code(uuid), public.set_checkin_rotating(uuid, boolean), public.pass_token(), public.my_open_checkins(),
  public.host_check_in(uuid, uuid, text) from anon, public;
grant execute on function public.renew_membership(uuid), public.set_org_renewal(uuid, boolean), public.org_roles_pickable(uuid), public.org_role_pick(uuid, boolean),
  public.org_team_self(uuid, boolean), public.thread_free_grid(uuid), public.checkin_code(uuid), public.set_checkin_rotating(uuid, boolean), public.pass_token(), public.my_open_checkins(),
  public.host_check_in(uuid, uuid, text) to authenticated;

-- the team list says which teams members can pick themselves
create or replace function public.org_teams(o uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'thread_id', t.thread_id, 'self_join', t.self_join,
    'lead', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) from profiles p where p.id = t.lead_id),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) order by p.full_name)
                           from org_team_members m join profiles p on p.id = m.user_id where m.team_id = t.id), '[]'::jsonb)
  ) order by t.created_at), '[]'::jsonb)
  from org_teams t where t.org_id = o and exists (select 1 from orgs g where g.id = o and g.school_id = public.my_school())
$$;
