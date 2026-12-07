-- 1. Groups going to an event together ("meet up before") get what makes people actually meet: a spot and a time,
--    counts you can show on the post, and a chat that closes itself after the event.
-- 2. Plans: "heading to commons at 6, want to come?" sent to friends you pick (or all of them), a few seats, a chat
--    for whoever's in. A group chat can turn what it agreed on into a plan, so it's official.

-- ---------- 1. event groups ----------
alter table public.threads add column if not exists meet_spot text check (meet_spot is null or length(meet_spot) <= 80);
alter table public.threads add column if not exists meet_at timestamptz;

create or replace function public.join_event_pod(e uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare ev public.events; t uuid; me uuid := auth.uid(); nm text; spot text; at_ timestamptz;
begin
  select * into ev from public.events where id = e and school_id = public.my_school();
  if not found then raise exception 'not found'; end if;
  if ev.starts_at < now() - interval '2 hours' then raise exception 'this already happened'; end if;
  select th.id into t from public.threads th join public.thread_members m on m.thread_id = th.id where th.event_id = e and m.user_id = me limit 1;
  if t is not null then return t; end if;
  -- the oldest group that still has room, so groups fill up before new ones start
  select th.id into t from public.threads th
   where th.event_id = e and (select count(*) from public.thread_members m where m.thread_id = th.id) < 6
   order by th.created_at limit 1;
  if t is null then
    -- a new group starts with somewhere to meet: by the event's own place, a quarter of an hour before
    spot := case when coalesce(ev.location_name, '') <> '' then 'outside ' || ev.location_name else null end;
    at_ := ev.starts_at - interval '15 minutes';
    insert into public.threads (school_id, kind, name, event_id, created_by, meet_spot, meet_at)
    values (ev.school_id, 'group', left('meet up · ' || ev.title, 60), e, me, left(spot, 80), at_) returning id into t;
  end if;
  insert into public.thread_members (thread_id, user_id) values (t, me) on conflict do nothing;
  select split_part(full_name, ' ', 1) into nm from public.profiles where id = me;
  select meet_spot, meet_at into spot, at_ from public.threads where id = t;
  perform public.system_message(t, nm || ' joined · ' || case when spot is not null then 'the plan is to meet ' || spot || '. change it in the event if somewhere else is better' else 'say hi and pick a spot to meet before' end);
  insert into public.event_rsvps (event_id, user_id, status) values (e, me, 'going')
    on conflict (event_id, user_id) do update set status = 'going';
  return t;
end $$;

/** Anyone in the group can move where and when it meets. Everyone in it is told in the chat. */
create or replace function public.pod_meet_set(e uuid, spot_ text, at_ timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid; nm text;
begin
  select th.id into t from public.threads th join public.thread_members m on m.thread_id = th.id where th.event_id = e and m.user_id = auth.uid() limit 1;
  if t is null then raise exception 'join the group first'; end if;
  if length(btrim(coalesce(spot_, ''))) < 2 then raise exception 'say where'; end if;
  update public.threads set meet_spot = left(btrim(spot_), 80), meet_at = coalesce(at_, meet_at) where id = t;
  select split_part(full_name, ' ', 1) into nm from public.profiles where id = auth.uid();
  perform public.system_message(t, nm || ' moved the meetup: ' || left(btrim(spot_), 80));
end $$;

create or replace function public.event_pod(e uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with mine as (select th.id, th.meet_spot, th.meet_at from public.threads th join public.thread_members m on m.thread_id = th.id where th.event_id = e and m.user_id = auth.uid() limit 1)
  select jsonb_build_object(
    'thread_id', (select id from mine), 'meet_spot', (select meet_spot from mine), 'meet_at', (select meet_at from mine),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) order by m.joined_at)
        from public.thread_members m join public.profiles p on p.id = m.user_id where m.thread_id = (select id from mine)), '[]'::jsonb),
    'groups', (select count(*) from public.threads th where th.event_id = e and exists (select 1 from public.thread_members m where m.thread_id = th.id)),
    'people', (select count(*) from public.thread_members m join public.threads th on th.id = m.thread_id where th.event_id = e))
  where exists (select 1 from public.events where id = e and school_id = public.my_school())
$$;

/** How many are going together to each of these events, for the line on a post. Only events with someone in a group come back. */
create or replace function public.pod_counts(ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(x.event_id, jsonb_build_object('groups', x.groups, 'people', x.people)), '{}'::jsonb) from (
    select th.event_id, count(distinct th.id)::int as groups, count(m.user_id)::int as people
      from public.threads th join public.thread_members m on m.thread_id = th.id join public.events ev on ev.id = th.event_id
     where th.event_id = any (ids) and ev.school_id = public.my_school()
     group by th.event_id) x
$$;

/** A group's chat is for getting there. Half a day after the event ends it empties, so it leaves everyone's list. */
create or replace function public.pods_close() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with gone as (
    delete from public.thread_members m using public.threads th, public.events ev
     where th.id = m.thread_id and ev.id = th.event_id and coalesce(ev.ends_at, ev.starts_at + interval '3 hours') < now() - interval '12 hours'
    returning 1)
  select count(*) into n from gone;
  return n;
end $$;
revoke execute on function public.pods_close() from anon, public, authenticated;

-- ---------- 2. plans ----------
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  what text not null check (length(btrim(what)) between 2 and 80),
  place text check (place is null or length(place) <= 80),
  at timestamptz not null, seats int not null default 5 check (seats between 2 and 12),
  thread_id uuid references public.threads(id) on delete set null,
  everyone boolean not null default false,   -- open to all my friends, not only the ones I picked
  own_chat boolean not null default false,   -- the chat was made for this plan (not a group chat that became one)
  cancelled_at timestamptz, created_at timestamptz not null default now());
alter table public.plans enable row level security;
create table if not exists public.plan_people (
  plan_id uuid not null references public.plans(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'asked' check (status in ('asked', 'in', 'out')), at timestamptz not null default now(), primary key (plan_id, user_id));
alter table public.plan_people enable row level security;
create index if not exists plan_people_user on public.plan_people (user_id, status);
create index if not exists plans_at on public.plans (at);

/** Make a plan and ask people. `ask` is the friends to ask; with `everyone_` any friend can see and join it too.
 *  From a group chat (`from_chat`), the people in the chat are asked and the chat is the plan's chat. */
create or replace function public.plan_make(what_ text, place_ text, at_ timestamptz, seats_ int default 5, ask uuid[] default '{}', everyone_ boolean default false, from_chat uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s uuid := public.my_school(); p uuid; nm text; u uuid; who uuid[]; line text;
begin
  if me is null or s is null then raise exception 'sign in first'; end if;
  if at_ < now() - interval '10 minutes' then raise exception 'pick a time that hasn''t passed'; end if;
  if (select count(*) from plans where host_id = me and created_at > now() - interval '1 day') >= 12 then raise exception 'that''s a lot of plans for one day. try again tomorrow'; end if;
  if from_chat is not null then
    if not exists (select 1 from thread_members where thread_id = from_chat and user_id = me) then raise exception 'you''re not in that chat'; end if;
    select array_agg(user_id) into who from thread_members where thread_id = from_chat and user_id <> me;
  else
    -- only friends can be asked
    select array_agg(x) into who from unnest(coalesce(ask, '{}')) x where public.are_friends(me, x);
  end if;
  who := coalesce(who, '{}');
  if cardinality(who) = 0 and not everyone_ then raise exception 'pick who to ask'; end if;
  insert into plans (school_id, host_id, what, place, at, seats, everyone, thread_id)
  values (s, me, btrim(what_), nullif(btrim(coalesce(place_, '')), ''), at_, greatest(2, least(coalesce(seats_, 5), 12)), coalesce(everyone_, false), from_chat) returning id into p;
  insert into plan_people (plan_id, user_id, status) values (p, me, 'in');
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  line := btrim(what_) || case when coalesce(btrim(place_), '') <> '' then ' · ' || btrim(place_) else '' end;
  foreach u in array who loop
    insert into plan_people (plan_id, user_id, status) values (p, u, 'asked') on conflict do nothing;
    perform public.notify(u, 'org_approved', nm || ' asked you along', '/plan/' || p, line);
  end loop;
  if from_chat is not null then perform public.system_message(from_chat, nm || ' made it a plan: ' || line || '. open it to say you''re in'); end if;
  return p;
end $$;

/** I'm in, or I'm out. The first person in besides the host opens the plan's chat; the host hears about each one. */
create or replace function public.plan_answer(p uuid, in_ boolean) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pl public.plans; nm text; n int; was text;
begin
  select * into pl from plans where id = p;
  if pl.id is null or pl.cancelled_at is not null then raise exception 'that plan is off'; end if;
  if pl.at < now() - interval '2 hours' then raise exception 'that one already happened'; end if;
  select status into was from plan_people where plan_id = p and user_id = me;
  if was is null and not (pl.everyone and public.are_friends(me, pl.host_id)) then raise exception 'that plan isn''t open to you'; end if;
  if me = pl.host_id then raise exception 'it''s your plan. call it off if it''s not happening'; end if;
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  if not in_ then
    insert into plan_people (plan_id, user_id, status) values (p, me, 'out') on conflict (plan_id, user_id) do update set status = 'out', at = now();
    if pl.thread_id is not null and was = 'in' then
      if pl.own_chat then delete from thread_members where thread_id = pl.thread_id and user_id = me; end if;   -- a chat that existed before the plan is left alone
      perform public.system_message(pl.thread_id, nm || ' can''t make it');
    end if;
    return 'out';
  end if;
  if coalesce(was, '') = 'in' then return 'in'; end if;
  perform pg_advisory_xact_lock(hashtext('plan:' || p::text));
  select count(*) into n from plan_people where plan_id = p and status = 'in';
  if n >= pl.seats then raise exception 'that one''s full'; end if;
  insert into plan_people (plan_id, user_id, status) values (p, me, 'in') on conflict (plan_id, user_id) do update set status = 'in', at = now();
  if pl.thread_id is null then
    insert into threads (school_id, kind, name, created_by) values (pl.school_id, 'group', left(pl.what, 60), pl.host_id) returning id into pl.thread_id;
    update plans set thread_id = pl.thread_id, own_chat = true where id = p;
    insert into thread_members (thread_id, user_id) values (pl.thread_id, pl.host_id) on conflict do nothing;
  end if;
  insert into thread_members (thread_id, user_id) values (pl.thread_id, me) on conflict do nothing;
  perform public.system_message(pl.thread_id, nm || ' is in');
  perform public.notify(pl.host_id, 'org_approved', nm || ' is in', '/plan/' || p, pl.what);
  return 'in';
end $$;

create or replace function public.plan_cancel(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare pl public.plans; u uuid; nm text;
begin
  select * into pl from plans where id = p;
  if pl.id is null or pl.host_id <> auth.uid() then raise exception 'only whoever made it can call it off'; end if;
  update plans set cancelled_at = now() where id = p;
  select split_part(full_name, ' ', 1) into nm from profiles where id = auth.uid();
  for u in select user_id from plan_people where plan_id = p and status = 'in' and user_id <> auth.uid() loop
    perform public.notify(u, 'org_approved', nm || ' called it off', '/plan/' || p, pl.what);
  end loop;
end $$;

/** One plan, if I can see it: mine, one I was asked to, or a friend's that's open to all their friends. */
create or replace function public.plan_get(p uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', pl.id, 'what', pl.what, 'place', pl.place, 'at', pl.at, 'seats', pl.seats, 'everyone', pl.everyone, 'thread_id', pl.thread_id,
           'cancelled', pl.cancelled_at is not null, 'mine', pl.host_id = auth.uid(),
           'host', jsonb_build_object('id', h.id, 'full_name', h.full_name, 'avatar_path', h.avatar_path),
           'me', (select status from plan_people where plan_id = pl.id and user_id = auth.uid()),
           'people', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'full_name', u.full_name, 'avatar_path', u.avatar_path, 'status', pp.status) order by case pp.status when 'in' then 0 when 'asked' then 1 else 2 end, pp.at), '[]'::jsonb)
                        from plan_people pp join profiles u on u.id = pp.user_id where pp.plan_id = pl.id and (pp.status = 'in' or pl.host_id = auth.uid() or pp.user_id = auth.uid())))
    from plans pl join profiles h on h.id = pl.host_id
   where pl.id = p and (pl.host_id = auth.uid() or exists (select 1 from plan_people where plan_id = pl.id and user_id = auth.uid()) or (pl.everyone and public.are_friends(auth.uid(), pl.host_id)))
$$;
/** Plans coming up that I can see, soonest first. */
create or replace function public.plans_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.plan_get(x.id) order by x.at), '[]'::jsonb) from (
    select pl.id, pl.at from plans pl
     where pl.cancelled_at is null and pl.at > now() - interval '90 minutes' and pl.at < now() + interval '14 days'
       and (pl.host_id = auth.uid()
         or exists (select 1 from plan_people pp where pp.plan_id = pl.id and pp.user_id = auth.uid() and pp.status <> 'out')
         or (pl.everyone and public.are_friends(auth.uid(), pl.host_id) and not exists (select 1 from plan_people pp where pp.plan_id = pl.id and pp.user_id = auth.uid() and pp.status = 'out')))
     order by pl.at limit 12) x
$$;

revoke execute on function public.pod_meet_set(uuid, text, timestamptz), public.pod_counts(uuid[]), public.plan_make(text, text, timestamptz, int, uuid[], boolean, uuid), public.plan_answer(uuid, boolean), public.plan_cancel(uuid), public.plan_get(uuid), public.plans_mine() from anon, public;
grant execute on function public.pod_meet_set(uuid, text, timestamptz), public.pod_counts(uuid[]), public.plan_make(text, text, timestamptz, int, uuid[], boolean, uuid), public.plan_answer(uuid, boolean), public.plan_cancel(uuid), public.plan_get(uuid), public.plans_mine() to authenticated;

do $$ begin
  perform cron.schedule('rally-pods-close', '23 * * * *', 'select public.pods_close()');
exception when others then null;   -- no scheduler here (a test database): the groups just stay
end $$;
