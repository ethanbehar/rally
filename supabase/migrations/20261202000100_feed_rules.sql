-- The feed's rules: what you've already seen, when a task is wanted and when it comes down, and how far a new
-- post travels (to the people closest to it first; to the whole campus once it lands, and only once the campus
-- is big enough for that to matter).

-- ---------- seen ----------
-- one row per thing that has been on your screen. an event can come back ("in 3 days", "today"), so those are
-- separate items: 'event:<id>', 'event:<id>:soon', 'event:<id>:today'. also 'task:<id>', 'post:<id>'.
create table public.feed_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item    text not null check (char_length(item) between 6 and 60),
  seen_at timestamptz not null default now(),
  primary key (user_id, item)
);
create index on public.feed_seen (item);
alter table public.feed_seen enable row level security;
create policy feed_seen_mine on public.feed_seen for select to authenticated using (user_id = auth.uid());

create or replace function public.mark_seen(items text[]) returns void
language sql security definer set search_path = public as $$
  insert into feed_seen (user_id, item)
  select auth.uid(), i from unnest(items[1:80]) i
   where auth.uid() is not null and char_length(i) between 6 and 60
  on conflict do nothing
$$;

create or replace function public.my_seen() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(item), '{}') from feed_seen where user_id = auth.uid() and seen_at > now() - interval '45 days'
$$;

-- ---------- tasks: roughly when, and when they come down ----------
alter table public.tasks add column when_hint text check (when_hint in ('tonight', 'tomorrow', 'week', 'anytime'));
alter table public.tasks add column expires_at timestamptz;
alter table public.tasks add column expiry_nudged_at timestamptz;
alter table public.tasks add column expired boolean not null default false;

-- an exact time: two hours after it. a rough one: the end of that stretch. neither ("now"): two days.
create or replace function public.task_expiry(due timestamptz, hint text, from_ timestamptz) returns timestamptz
language sql stable as $$
  select case
    when due is not null then due + interval '2 hours'
    when hint = 'tonight'  then (date_trunc('day', from_ at time zone 'America/New_York') + interval '1 day 3 hours') at time zone 'America/New_York'
    when hint = 'tomorrow' then (date_trunc('day', from_ at time zone 'America/New_York') + interval '2 days 3 hours') at time zone 'America/New_York'
    when hint = 'week'     then from_ + interval '7 days'
    when hint = 'anytime'  then from_ + interval '14 days'
    else from_ + interval '48 hours' end
$$;

create or replace function public.tasks_set_expiry() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.expires_at is null then new.expires_at := public.task_expiry(new.due_at, new.when_hint, coalesce(new.created_at, now())); end if;
  elsif new.due_at is distinct from old.due_at or new.when_hint is distinct from old.when_hint then
    new.expires_at := public.task_expiry(new.due_at, new.when_hint, now());
    new.expiry_nudged_at := null;
  end if;
  return new;
end $$;
create trigger tasks_expiry before insert or update on public.tasks
  for each row execute function public.tasks_set_expiry();

-- tasks already up get a fresh clock from today, so nothing vanishes the moment this ships
update public.tasks set expires_at = public.task_expiry(case when due_at > now() then due_at end, when_hint, now()) where status = 'open';

-- the poster gives an unclaimed task more time
create or replace function public.extend_task(t uuid, hint text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare tk public.tasks; x timestamptz;
begin
  select * into tk from tasks where id = t for update;
  if tk.id is null or tk.poster_id <> auth.uid() then raise exception 'not your task'; end if;
  if tk.status <> 'open' then raise exception 'it''s no longer open'; end if;
  if hint not in ('tonight', 'tomorrow', 'week', 'anytime') then raise exception 'pick how long'; end if;
  x := public.task_expiry(null, hint, now());
  update tasks set when_hint = hint, due_at = null, expires_at = x, expiry_nudged_at = null where id = t;
  return x;
end $$;

-- every few minutes: warn the poster a little before an unclaimed task comes down, then take it down. taking it
-- down is an ordinary cancel, so a card hold is released the same way.
create or replace function public.tasks_tick() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id, poster_id, title, expires_at from tasks
            where status = 'open' and expiry_nudged_at is null and expires_at is not null
              and expires_at > now() and expires_at - now() < least(interval '3 hours', (expires_at - created_at) / 4)
            limit 200 loop
    update tasks set expiry_nudged_at = now() where id = r.id;
    perform public.notify(r.poster_id, 'task', 'no one has claimed "' || r.title || '" yet', '/task/' || r.id, 'it comes down soon · give it more time, or let it go');
  end loop;
  for r in select id, poster_id, title from tasks where status = 'open' and expires_at is not null and expires_at < now() limit 200 loop
    update tasks set status = 'cancelled', cancelled_at = now(), expired = true where id = r.id and status = 'open';
    perform public.notify(r.poster_id, 'task', '"' || r.title || '" came down', '/task/' || r.id, 'no one claimed it in time · you weren''t charged');
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-tasks-tick', '*/10 * * * *', 'select public.tasks_tick()');
  end if;
end $$;

-- ---------- how far a post travels ----------
-- small campus: everything goes to everyone. past ~150 people, a new event or post starts with the people closest
-- to it (the app decides who that is: the org's members and followers, matching interests, friends) and goes
-- campus-wide once enough of the people who saw it saved or upvoted it. the bar grows with the campus.
-- returns whether the rule is on, how many people count, the bar, the ids that have gone wide, and my orgs.
create or replace function public.feed_gate() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare sch uuid := public.my_school(); n int; need int; rate numeric := 0.10;
begin
  select count(*) into n from profiles where school_id = sch and onboarded and deleted_at is null;
  need := greatest(8, least(40, n / 25));
  return jsonb_build_object(
    'on', n >= 150, 'people', n, 'need', need,
    'orgs', (select coalesce(jsonb_agg(distinct o), '[]') from (
               select org_id o from org_members where user_id = auth.uid() and status = 'active'
               union select org_id from org_follows where user_id = auth.uid()) x),
    'wide', case when n < 150 then '[]'::jsonb else (
      select coalesce(jsonb_agg(k), '[]') from (
        select 'event:' || e.id k
          from events e
          left join lateral (select count(*) c from feed_seen s where s.item like 'event:' || e.id || '%') seen on true
          left join lateral (select count(*) c from event_rsvps r where r.event_id = e.id and r.status <> 'not_going') sv on true
         where e.school_id = sch and e.starts_at > now() - interval '3 hours'
           and ((seen.c >= need and sv.c >= seen.c * rate)
             or (e.created_at < now() - interval '24 hours' and seen.c >= 3 and sv.c >= greatest(2, seen.c * rate)))
        union all
        select 'post:' || p.id
          from posts p
          left join lateral (select count(*) c from feed_seen s where s.item = 'post:' || p.id) seen on true
          left join lateral (select count(*) c from post_votes v where v.post_id = p.id) sv on true
         where p.school_id = sch and p.deleted_at is null and p.created_at > now() - interval '14 days'
           and ((seen.c >= need and sv.c >= seen.c * rate)
             or (p.created_at < now() - interval '24 hours' and seen.c >= 3 and sv.c >= greatest(2, seen.c * rate)))
      ) w) end);
end $$;

revoke all on function public.mark_seen(text[]), public.my_seen(), public.extend_task(uuid, text), public.feed_gate(), public.tasks_tick() from public, anon;
grant execute on function public.mark_seen(text[]), public.my_seen(), public.extend_task(uuid, text), public.feed_gate() to authenticated;
