-- Quests released on a schedule. Rally's team lines a school's quests up once; a daily job puts the next one out every
-- two weeks. Three days before each release the team gets a heads-up (the admin alert on home) so they can swap or
-- skip it. Nothing goes out while a school has fewer active people than its minimum (50 unless changed), and when a
-- school crosses that line the next release is three days away, so the heads-up still comes first.
-- A quest the schedule releases is the same as one published by hand: no longer a draft, starting now, running for
-- the length it was given.

create table if not exists public.quest_schedule (
  school_id   uuid primary key references public.schools (id) on delete cascade,
  every_days  int not null default 14 check (every_days between 1 and 180),
  min_active  int not null default 50 check (min_active between 0 and 100000),
  next_at     timestamptz,                      -- when the next one goes out (9 am eastern on its day)
  paused      boolean not null default false,
  held        boolean not null default false,   -- the job last found the school under its minimum
  warned_for  timestamptz,                      -- the release date the team has had its heads-up for
  empty_told  boolean not null default false,   -- the team has been told the list is empty
  updated_at  timestamptz not null default now()
);
create table if not exists public.quest_queue (
  quest_id    uuid primary key references public.quests (id) on delete cascade,
  school_id   uuid not null references public.schools (id) on delete cascade,
  position    int not null,
  added_at    timestamptz not null default now(),
  released_at timestamptz,                      -- null while it waits its turn
  by_hand     boolean not null default false    -- it went out because someone published it, not on the schedule
);
create index if not exists quest_queue_school on public.quest_queue (school_id, position) where released_at is null;
alter table public.quest_schedule enable row level security;
alter table public.quest_queue enable row level security;

alter table public.admin_alerts add column if not exists link text;

/** 9 am eastern on a day: the time of day releases happen. */
create or replace function public.quest_day(d date) returns timestamptz
language sql stable as $$ select (d + time '09:00') at time zone 'America/New_York' $$;

create or replace function public.quest_schedule_row(s uuid) returns void
language sql security definer set search_path = public as $$
  insert into quest_schedule (school_id) values (s) on conflict (school_id) do nothing
$$;

/** Make a quest visible, exactly as publishing it by hand does, keeping the length it was given. */
create or replace function public.quest_release_(q uuid, now_ timestamptz, by_hand_ boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  update quests set hidden = false,
         ends_at = case when ends_at is null then null else now_ + greatest(ends_at - starts_at, interval '1 day') end,
         starts_at = now_
   where id = q;
  update quest_queue set released_at = now_, by_hand = by_hand_ where quest_id = q;
end $$;

/** The daily job. `now_` is only passed by tests. */
create or replace function public.quest_schedule_tick(now_ timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare s record; nxt record; n int; act int; left_ int;
        today date := (now_ at time zone 'America/New_York')::date;
begin
  for s in select qs.*, coalesce(sc.short_name, sc.name) as nm from quest_schedule qs join schools sc on sc.id = qs.school_id loop
    -- one that was published by hand in the meantime is off the list
    update quest_queue qq set released_at = now_, by_hand = true from quests q
     where q.id = qq.quest_id and qq.school_id = s.school_id and qq.released_at is null and not q.hidden;
    if s.paused then continue; end if;

    select count(*) into n from quest_queue where school_id = s.school_id and released_at is null;
    if n = 0 then
      if not s.empty_told then
        insert into admin_alerts (kind, school_id, title, body, link) values ('quest', s.school_id,
          'the quest list is empty', s.nm || ' · nothing will go out until you add one', '/quest-admin');
        update quest_schedule set empty_told = true where school_id = s.school_id;
      end if;
      continue;
    end if;

    act := public.school_count(s.school_id, 'active');
    if act < s.min_active then   -- holding: nothing goes out and nobody is alerted
      update quest_schedule set held = true where school_id = s.school_id and not held;
      continue;
    end if;
    if s.held or s.next_at is null then   -- just crossed the line (or the first time): a few days out, never at once
      s.next_at := greatest(coalesce(s.next_at, '-infinity'::timestamptz), public.quest_day(today + 3));
      update quest_schedule set held = false, next_at = s.next_at where school_id = s.school_id;
    end if;

    select q.id, q.title into nxt from quest_queue qq join quests q on q.id = qq.quest_id
     where qq.school_id = s.school_id and qq.released_at is null order by qq.position, qq.added_at limit 1;

    if now_ >= s.next_at then
      perform public.quest_release_(nxt.id, now_);
      s.next_at := public.quest_day((s.next_at at time zone 'America/New_York')::date + s.every_days);
      if s.next_at <= now_ then s.next_at := public.quest_day(today + s.every_days); end if;   -- the job was off for a while: no catching up in a burst
      left_ := n - 1;
      update quest_schedule set next_at = s.next_at, empty_told = (left_ = 0), updated_at = now_ where school_id = s.school_id;
      if left_ <= 1 then
        insert into admin_alerts (kind, school_id, title, body, link) values ('quest', s.school_id,
          'the quest list is running out',
          nxt.title || ' went out at ' || s.nm || ' · ' || case when left_ = 0 then 'none left after it' else '1 left after it' end, '/quest-admin');
      end if;
    elsif now_ >= s.next_at - interval '3 days' and s.warned_for is distinct from s.next_at then
      insert into admin_alerts (kind, school_id, title, body, link) values ('quest', s.school_id,
        'next quest goes out ' || to_char(s.next_at at time zone 'America/New_York', 'FMday'),
        nxt.title || ' · ' || s.nm || ' · swap or skip it', '/quest-admin');
      update quest_schedule set warned_for = s.next_at where school_id = s.school_id;
    end if;
  end loop;
end $$;

-- ---------- for rally's team ----------
/** The list, the settings, and whether it's holding and why. */
create or replace function public.quest_schedule_get() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); r quest_schedule; act int; n int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if s is null then return null; end if;
  select * into r from quest_schedule where school_id = s;
  act := public.school_count(s, 'active');
  select count(*) into n from quest_queue qq join quests q on q.id = qq.quest_id where qq.school_id = s and qq.released_at is null and q.hidden;
  return jsonb_build_object(
    'every_days', coalesce(r.every_days, 14), 'min_active', coalesce(r.min_active, 50), 'paused', coalesce(r.paused, false),
    'next_at', r.next_at, 'active', act,
    'holding', case when coalesce(r.paused, false) then 'paused' when n = 0 then 'empty' when act < coalesce(r.min_active, 50) then 'few' end,
    'school', (select coalesce(short_name, name) from schools where id = s),
    'queue', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'cover_path', q.cover_path,
                 'stops', (select count(*)::int from quest_stops st where st.quest_id = q.id)) order by qq.position, qq.added_at), '[]'::jsonb)
                from quest_queue qq join quests q on q.id = qq.quest_id where qq.school_id = s and qq.released_at is null and q.hidden),
    'drafts', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'cover_path', q.cover_path,
                 'stops', (select count(*)::int from quest_stops st where st.quest_id = q.id)) order by q.created_at desc), '[]'::jsonb)
                 from quests q where q.school_id = s and q.hidden
                  and not exists (select 1 from quest_queue qq where qq.quest_id = q.id and qq.released_at is null)),
    'released', (select coalesce(jsonb_agg(x order by x.released_at desc), '[]'::jsonb) from (
                   select q.id, q.title, qq.released_at, qq.by_hand from quest_queue qq join quests q on q.id = qq.quest_id
                    where qq.school_id = s and qq.released_at is not null order by qq.released_at desc limit 5) x));
end $$;

/** Put a draft quest at the end of the list. */
create or replace function public.quest_queue_add(q uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); was int; today date := (now() at time zone 'America/New_York')::date;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from quests where id = q and school_id = s and hidden) then raise exception 'only a draft quest at this school can go on the list'; end if;
  if (select count(*) from quest_stops where quest_id = q) < 2 then raise exception 'give it at least two stops first'; end if;
  perform public.quest_schedule_row(s);
  select count(*) into was from quest_queue where school_id = s and released_at is null;
  insert into quest_queue (quest_id, school_id, position)
    values (q, s, (select coalesce(max(position), 0) + 1 from quest_queue where school_id = s))
    on conflict (quest_id) do update set released_at = null, by_hand = false, added_at = now(),
      position = (select coalesce(max(position), 0) + 1 from quest_queue where school_id = s);
  -- the first one onto an empty list never goes out the same day: the heads-up comes first
  update quest_schedule set empty_told = false, updated_at = now(),
         next_at = case when was = 0 and next_at is not null and next_at < public.quest_day(today + 3) then public.quest_day(today + 3) else next_at end
   where school_id = s;
end $$;

/** Take one off the list. The quest stays a draft. */
create or replace function public.quest_queue_remove(q uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  delete from quest_queue where quest_id = q and school_id = public.my_school() and released_at is null;
end $$;

/** Swap one with its neighbour: by_ = -1 moves it up, 1 moves it down. */
create or replace function public.quest_queue_move(q uuid, by_ int) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); ids uuid[]; i int; j int; k int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select array_agg(qq.quest_id order by qq.position, qq.added_at) into ids from quest_queue qq where qq.school_id = s and qq.released_at is null;
  i := array_position(ids, q);
  if i is null then raise exception 'not on the list'; end if;
  j := i + sign(by_)::int;
  if j < 1 or j > array_length(ids, 1) or j = i then return; end if;
  ids[i] := ids[j]; ids[j] := q;
  for k in 1 .. array_length(ids, 1) loop update quest_queue set position = k where quest_id = ids[k]; end loop;
end $$;

/** Skip the next one: it goes to the back of the list and the one after it goes out instead. */
create or replace function public.quest_queue_skip() returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); q uuid;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select quest_id into q from quest_queue where school_id = s and released_at is null order by position, added_at limit 1;
  if q is null then return; end if;
  update quest_queue set position = (select max(position) + 1 from quest_queue where school_id = s) where quest_id = q;
end $$;

/** Put one out right now (the next one unless told which). The one after it follows a full interval from today. */
create or replace function public.quest_release_now(q uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); today date := (now() at time zone 'America/New_York')::date; left_ int;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if q is null then select quest_id into q from quest_queue where school_id = s and released_at is null order by position, added_at limit 1; end if;
  if q is null or not exists (select 1 from quest_queue where quest_id = q and school_id = s and released_at is null) then raise exception 'not on the list'; end if;
  perform public.quest_release_(q, now());
  select count(*) into left_ from quest_queue where school_id = s and released_at is null;
  update quest_schedule set next_at = public.quest_day(today + every_days), empty_told = (left_ = 0), updated_at = now() where school_id = s;
  return q;
end $$;

/** Change the settings; anything left null stays as it is. */
create or replace function public.quest_schedule_set(every_ int default null, min_ int default null, next_ date default null, paused_ boolean default null) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); today date := (now() at time zone 'America/New_York')::date;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if s is null then raise exception 'no school'; end if;
  if every_ is not null and every_ not between 1 and 180 then raise exception 'between 1 and 180 days'; end if;
  if min_ is not null and min_ not between 0 and 100000 then raise exception 'that minimum is out of range'; end if;
  if next_ is not null and next_ < today then raise exception 'pick today or later'; end if;
  perform public.quest_schedule_row(s);
  update quest_schedule set
         every_days = coalesce(every_, every_days), min_active = coalesce(min_, min_active), paused = coalesce(paused_, paused),
         next_at = case when next_ is not null then public.quest_day(next_)
                        -- coming back from a pause with the date already gone: a few days out, so the heads-up comes first
                        when paused_ is false and paused and next_at is not null and next_at <= now() then public.quest_day(today + 3)
                        else next_at end,
         updated_at = now()
   where school_id = s;
end $$;

-- the alert on home: quest notes stay up for a week like milestones, and carry where a tap should go
create or replace function public.admin_alert() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then (select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'created_at', a.created_at, 'kind', a.kind, 'link', a.link)
    from admin_alerts a
    where a.cleared_at is null
      and a.created_at > now() - case when a.kind in ('milestone', 'owner', 'quest') then interval '7 days' else interval '1 day' end
      and (public.is_admin() or (a.kind in ('milestone', 'owner') and a.school_id = (select school_id from profiles where id = auth.uid())))
    order by a.created_at desc limit 1) end
$$;

revoke execute on function public.quest_day(date), public.quest_schedule_row(uuid), public.quest_release_(uuid, timestamptz, boolean), public.quest_schedule_tick(timestamptz) from anon, public, authenticated;
revoke execute on function public.quest_schedule_get(), public.quest_queue_add(uuid), public.quest_queue_remove(uuid), public.quest_queue_move(uuid, int), public.quest_queue_skip(), public.quest_release_now(uuid), public.quest_schedule_set(int, int, date, boolean), public.admin_alert() from anon, public;
grant execute on function public.quest_schedule_get(), public.quest_queue_add(uuid), public.quest_queue_remove(uuid), public.quest_queue_move(uuid, int), public.quest_queue_skip(), public.quest_release_now(uuid), public.quest_schedule_set(int, int, date, boolean), public.admin_alert() to authenticated;

-- once a day, a little after 9 am eastern in winter and 10 am in summer
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-quest-schedule', '10 14 * * *', 'select public.quest_schedule_tick()');
  end if;
exception when others then null;   -- no scheduler here (a test database)
end $$;
