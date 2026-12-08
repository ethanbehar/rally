-- Weekly hours for an org: the standing times something is open, like a ski club's tuning hours or a swim club's pool
-- hours. Not an event to say you're going to; something members just need to know about and drop into.
--   "same every week": which days, from when to when. A week can be marked "none this week".
--   "changes week to week": officers set each week's times (or "none this week"); on sunday evening they're reminded
--   if the coming week isn't set.
-- They show on the org page with "open now", and in each member's week. Members hear when hours are added, changed,
-- set for a week, or off for a week.

create table if not exists public.org_hours (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 40),
  kind text not null default 'weekly' check (kind in ('weekly', 'varies')),
  place text check (place is null or length(place) <= 80),
  days smallint[] check (days is null or (cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]::smallint[])),   -- 0 is sunday
  starts time, ends time,   -- an end before the start runs past midnight
  note text check (note is null or length(note) <= 140),
  until date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (kind = 'varies' or (days is not null and starts is not null and ends is not null and starts <> ends)));
create index if not exists org_hours_org on public.org_hours (org_id);
alter table public.org_hours enable row level security;   -- read and written through the functions below

-- one row per week that's been set (changes week to week) or taken off (either kind). weeks start on monday
create table if not exists public.org_hours_weeks (
  hours_id uuid not null references public.org_hours(id) on delete cascade,
  week_of date not null check (extract(isodow from week_of) = 1),
  none boolean not null default false,
  set_at timestamptz not null default now(),
  primary key (hours_id, week_of));
alter table public.org_hours_weeks enable row level security;
create table if not exists public.org_hours_times (
  id bigint generated always as identity primary key,
  hours_id uuid not null references public.org_hours(id) on delete cascade,
  on_date date not null, starts time not null, ends time not null check (ends <> starts),
  unique (hours_id, on_date, starts));
alter table public.org_hours_times enable row level security;

create or replace function public.hours_today() returns date language sql stable as $$ select (now() at time zone 'America/New_York')::date $$;
create or replace function public.hours_week(d date) returns date language sql immutable as $$ select (date_trunc('week', d))::date $$;
create or replace function public.hm(t time) returns text language sql immutable as $$ select replace(lower(to_char(t, 'FMHH12:MIam')), ':00', '') $$;

/** One set of hours as the app wants it: the pattern, and the six weeks from this one (set times, or none). */
create or replace function public.hours_json(h public.org_hours) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', h.id, 'org_id', h.org_id, 'title', h.title, 'kind', h.kind, 'place', h.place, 'days', to_jsonb(h.days),
    'starts', to_char(h.starts, 'HH24:MI'), 'ends', to_char(h.ends, 'HH24:MI'), 'note', h.note, 'until', h.until, 'updated_at', h.updated_at,
    'weeks', coalesce((select jsonb_agg(jsonb_build_object('week_of', w.week_of, 'none', w.none,
        'times', coalesce((select jsonb_agg(jsonb_build_object('date', t.on_date, 'starts', to_char(t.starts, 'HH24:MI'), 'ends', to_char(t.ends, 'HH24:MI')) order by t.on_date, t.starts)
                           from org_hours_times t where t.hours_id = h.id and t.on_date between w.week_of and w.week_of + 6), '[]'::jsonb)) order by w.week_of)
      from org_hours_weeks w where w.hours_id = h.id and w.week_of >= public.hours_week(public.hours_today()) and w.week_of < public.hours_week(public.hours_today()) + 42), '[]'::jsonb))
$$;

/** An org's weekly hours, for its page. Anyone at its school can see them. */
create or replace function public.org_hours_list(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.hours_json(h) order by h.kind, h.days[1], h.starts, h.title), '[]'::jsonb)
    from org_hours h join orgs og on og.id = h.org_id
   where h.org_id = o and og.school_id = public.my_school() and (h.until is null or h.until >= public.hours_today())
$$;

/** The weekly hours of every org I'm in, for my week. */
create or replace function public.my_org_hours() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.hours_json(h) || jsonb_build_object('org', jsonb_build_object('id', og.id, 'name', og.name, 'logo_path', og.logo_path, 'color', og.color))), '[]'::jsonb)
    from org_hours h join orgs og on og.id = h.org_id
    join org_members m on m.org_id = og.id and m.user_id = auth.uid() and m.status = 'active'
   where og.school_id = public.my_school() and (h.until is null or h.until >= public.hours_today())
$$;

create or replace function public.hours_tell(o uuid, title_ text, line text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in select user_id from org_members where org_id = o and status = 'active' and user_id is distinct from auth.uid() loop
    perform public.notify(u, 'board', title_, '/org/' || o, line);
  end loop;
end $$;
revoke execute on function public.hours_tell(uuid, text, text) from anon, public, authenticated;

/** Officers add or change hours (`h` without an id adds). Members are told, at most once an hour per set of hours. */
create or replace function public.org_hours_save(o uuid, h jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid := nullif(h ->> 'id', '')::uuid; og public.orgs; k text := coalesce(nullif(h ->> 'kind', ''), 'weekly'); ds smallint[]; s time; e time;
        t text := btrim(coalesce(h ->> 'title', '')); pl text := nullif(btrim(coalesce(h ->> 'place', '')), ''); was public.org_hours; line text;
begin
  select * into og from orgs where id = o and school_id = public.my_school();
  if og.id is null then raise exception 'org not found'; end if;
  if not public.is_org_officer(o) then raise exception 'officers set the hours'; end if;
  if k not in ('weekly', 'varies') then raise exception 'pick how the hours go'; end if;
  if k = 'weekly' then
    select array_agg(distinct x::smallint order by x::smallint) into ds from jsonb_array_elements_text(coalesce(h -> 'days', '[]'::jsonb)) x;
    if ds is null then raise exception 'pick at least one day'; end if;
    begin s := (h ->> 'starts')::time; e := (h ->> 'ends')::time; exception when others then raise exception 'pick a start and an end'; end;
    if s is null or e is null or s = e then raise exception 'pick a start and an end'; end if;
  end if;
  if (select count(*) from org_hours where org_id = o and id is distinct from id_) >= 12 then raise exception 'twelve sets of hours is the most'; end if;
  if id_ is null then
    insert into org_hours (org_id, title, kind, place, days, starts, ends, note, until, created_by)
    values (o, t, k, pl, ds, s, e, nullif(btrim(coalesce(h ->> 'note', '')), ''), nullif(h ->> 'until', '')::date, auth.uid()) returning id into id_;
  else
    select * into was from org_hours where id = id_ and org_id = o;
    if was.id is null then raise exception 'those hours are gone'; end if;
    update org_hours set title = t, kind = k, place = pl, days = ds, starts = s, ends = e,
           note = nullif(btrim(coalesce(h ->> 'note', '')), ''), until = nullif(h ->> 'until', '')::date, updated_at = now() where id = id_;
  end if;
  -- members hear about new hours, or a new day, time or place (not a quick fix to something just posted).
  -- hours that change week to week are told about when each week is set
  if k = 'weekly' and (was.id is null or (was.kind, was.days, was.starts, was.ends, was.place) is distinct from (k, ds, s, e, pl)) and (was.id is null or was.updated_at < now() - interval '1 hour') then
    line := (select string_agg((array['sun','mon','tue','wed','thu','fri','sat'])[d + 1], ' & ' order by d) from unnest(ds) d) || ' · ' || public.hm(s) || '–' || public.hm(e) || coalesce(' · ' || pl, '');
    perform public.hours_tell(o, og.name || case when was.id is null then ' posted ' else ' changed ' end || lower(t) || '. you''ll want to see this. probably.', line);
  end if;
  return id_;
end $$;

/** One week's hours: for hours that change week to week, the times that week (an empty list means none that week);
 *  for hours that are the same every week, `none_` takes that week off (or false puts it back). Members are told. */
create or replace function public.org_hours_week(h uuid, week_of_ date, times jsonb default '[]'::jsonb, none_ boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare x public.org_hours; og public.orgs; wk date := public.hours_week(week_of_); r jsonb; line text; n int := 0; d date;
begin
  select * into x from org_hours where id = h;
  if x.id is null then raise exception 'those hours are gone'; end if;
  select * into og from orgs where id = x.org_id and school_id = public.my_school();
  if og.id is null or not public.is_org_officer(og.id) then raise exception 'officers set the hours'; end if;
  if wk < public.hours_week(public.hours_today()) then raise exception 'that week is over'; end if;
  if wk > public.hours_week(public.hours_today()) + 35 then raise exception 'up to six weeks ahead'; end if;
  delete from org_hours_times where hours_id = h and on_date between wk and wk + 6;
  if x.kind = 'weekly' then
    if none_ then insert into org_hours_weeks (hours_id, week_of, none) values (h, wk, true) on conflict (hours_id, week_of) do update set none = true, set_at = now();
    else delete from org_hours_weeks where hours_id = h and week_of = wk; end if;
  else
    for r in select * from jsonb_array_elements(coalesce(times, '[]'::jsonb)) loop
      d := (r ->> 'date')::date;
      if d < wk or d > wk + 6 then raise exception 'each time has to be in that week'; end if;
      insert into org_hours_times (hours_id, on_date, starts, ends) values (h, d, (r ->> 'starts')::time, (r ->> 'ends')::time) on conflict do nothing;
      n := n + 1;
    end loop;
    if n > 14 then raise exception 'that''s a lot of times for one week'; end if;
    insert into org_hours_weeks (hours_id, week_of, none) values (h, wk, n = 0) on conflict (hours_id, week_of) do update set none = excluded.none, set_at = now();
  end if;
  -- what members are told: the times, or that there are none
  if (x.kind = 'weekly' and none_) or (x.kind = 'varies' and n = 0) then
    perform public.hours_tell(og.id, 'no ' || lower(x.title) || ' ' || case when wk = public.hours_week(public.hours_today()) then 'this week' else 'the week of ' || lower(to_char(wk, 'Mon FMDD')) end || '. noted.', og.name);
  elsif x.kind = 'varies' then
    select string_agg(lower(to_char(t.on_date, 'Dy')) || ' ' || public.hm(t.starts) || '–' || public.hm(t.ends), ', ' order by t.on_date, t.starts) into line from org_hours_times t where t.hours_id = h and t.on_date between wk and wk + 6;
    perform public.hours_tell(og.id, og.name || ' posted ' || case when wk = public.hours_week(public.hours_today()) then 'this week''s ' else 'next week''s ' end || lower(x.title) || '. you''ll want to see this. probably.', line || coalesce(' · ' || x.place, ''));
  end if;
end $$;

create or replace function public.org_hours_delete(id_ uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from org_hours where id = id_;
  if o is null then return; end if;
  if not public.is_org_officer(o) then raise exception 'officers set the hours'; end if;
  delete from org_hours where id = id_;
end $$;

/** Sunday evening: officers of hours that change week to week, whose coming week isn't set, get a reminder. */
create or replace function public.org_hours_remind() returns int
language plpgsql security definer set search_path = public as $$
declare x record; u uuid; n int := 0; wk date := public.hours_week(public.hours_today() + 1);
begin
  for x in select h.*, og.name as org_name from org_hours h join orgs og on og.id = h.org_id
            where h.kind = 'varies' and (h.until is null or h.until >= wk)
              and not exists (select 1 from org_hours_weeks w where w.hours_id = h.id and w.week_of = wk) loop
    for u in select user_id from org_members where org_id = x.org_id and status = 'active' and role <> 'member' loop
      perform public.notify(u, 'org', 'set this week''s ' || lower(x.title) || ' · ' || x.org_name, '/org/' || x.org_id, 'members see them in their week once you do');
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.org_hours_remind() from anon, public, authenticated;
do $$ begin
  perform cron.schedule('rally-hours-remind', '7 23 * * 0', 'select public.org_hours_remind()');   -- 6pm sunday, east coast
exception when others then null;   -- no scheduler here (a test database)
end $$;

revoke execute on function public.org_hours_list(uuid), public.my_org_hours(), public.org_hours_save(uuid, jsonb), public.org_hours_week(uuid, date, jsonb, boolean), public.org_hours_delete(uuid) from anon, public;
grant execute on function public.org_hours_list(uuid), public.my_org_hours(), public.org_hours_save(uuid, jsonb), public.org_hours_week(uuid, date, jsonb, boolean), public.org_hours_delete(uuid) to authenticated;

-- the words go through the same check as other posts
drop trigger if exists gate_text on public.org_hours;
create trigger gate_text before insert or update of title, place, note on public.org_hours for each row execute function public.gate_row('weekly hours', 'title', 'place', 'note');
