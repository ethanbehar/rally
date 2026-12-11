-- Series of events (one post, several dates), round 2 (Ethan, Dec 11). Ski club only opens sign-ups before each trip
-- and announces each one, so every date gets its own switches:
--   signups_open_at  sign-ups open at this time (null = open now)
--   signups_closed   the host closed sign-ups for this date by hand
--   announce_at      the date's details show from this time (null = shown now); before then people see the day and
--                    "details soon"
--   hidden           the host is keeping this date under wraps by hand (same "details soon" until they switch it on)
-- Also: combining events you already posted into one series (merge_events), and merged events point at the series.
alter table public.event_dates add column if not exists signups_open_at timestamptz;
alter table public.event_dates add column if not exists signups_closed boolean not null default false;
alter table public.event_dates add column if not exists announce_at timestamptz;
alter table public.event_dates add column if not exists hidden boolean not null default false;
alter table public.events add column if not exists merged_into uuid references public.events (id) on delete set null;

-- the same sign-up as before, plus the per-date switches
create or replace function public.date_rsvp(d uuid, going boolean) returns text
language plpgsql security definer set search_path = public as $$
declare dt public.event_dates; ev public.events; me uuid := auth.uid(); n int; was text; nxt uuid; st text;
begin
  select * into dt from public.event_dates where id = d;
  select * into ev from public.events where id = dt.event_id and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  select status into was from public.event_date_rsvps where date_id = d and user_id = me;
  if not going then
    delete from public.event_date_rsvps where date_id = d and user_id = me;
    if was = 'going' then
      select user_id into nxt from public.event_date_rsvps where date_id = d and status = 'waitlist' order by created_at limit 1;
      if nxt is not null then
        update public.event_date_rsvps set status = 'going' where date_id = d and user_id = nxt;
        insert into public.notifications (user_id, kind, title, body, link)
        values (nxt, 'event', 'a seat opened up', 'you''re off the waitlist for ' || dt.title, '/event/' || ev.id);
      end if;
    end if;
    return 'out';
  end if;
  if was is not null then return was; end if;
  if dt.hidden or (dt.announce_at is not null and dt.announce_at > now()) then raise exception 'that one hasn''t been announced yet'; end if;
  if dt.signups_closed then raise exception 'sign-ups are closed for that one'; end if;
  if dt.signups_open_at is not null and dt.signups_open_at > now() then
    raise exception 'sign-ups open %', to_char(dt.signups_open_at at time zone 'America/New_York', 'Dy Mon FMDD at FMHH12:MIam');
  end if;
  if ev.signups_close_at is not null and ev.signups_close_at < now() then raise exception 'sign-ups are closed'; end if;
  if dt.starts_at < now() - interval '3 hours' then raise exception 'that date has passed'; end if;
  select count(*) into n from public.event_date_rsvps where date_id = d and status = 'going';
  st := case when dt.capacity is not null and n >= dt.capacity then 'waitlist' else 'going' end;
  insert into public.event_date_rsvps (date_id, user_id, status) values (d, me, st);
  insert into public.event_rsvps (event_id, user_id, status) values (ev.id, me, 'going')
  on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
  return st;
end $$;
revoke all on function public.date_rsvp(uuid, boolean) from public, anon;
grant execute on function public.date_rsvp(uuid, boolean) to authenticated;

-- setting the dates now carries the switches too (kept dates keep their sign-ups)
create or replace function public.set_event_dates(e uuid, dates jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare x jsonb; i int := 0; keep uuid[] := '{}'; did uuid; first_at timestamptz; last_at timestamptz;
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  if jsonb_typeof(dates) <> 'array' or jsonb_array_length(dates) > 40 then raise exception 'that is too many dates'; end if;
  for x in select * from jsonb_array_elements(dates) loop
    i := i + 1;
    did := nullif(x ->> 'id', '')::uuid;
    if did is not null and exists (select 1 from public.event_dates where id = did and event_id = e) then
      update public.event_dates set starts_at = (x ->> 'starts_at')::timestamptz, title = left(trim(x ->> 'title'), 60), note = nullif(left(trim(coalesce(x ->> 'note', '')), 60), ''),
        cover_path = nullif(x ->> 'cover_path', ''), capacity = nullif(x ->> 'capacity', '')::int, position = i,
        signups_open_at = nullif(x ->> 'signups_open_at', '')::timestamptz, announce_at = nullif(x ->> 'announce_at', '')::timestamptz,
        signups_closed = coalesce((x ->> 'signups_closed')::boolean, signups_closed), hidden = coalesce((x ->> 'hidden')::boolean, hidden)
      where id = did;
    else
      insert into public.event_dates (event_id, starts_at, title, note, cover_path, capacity, position, signups_open_at, announce_at, signups_closed, hidden)
      values (e, (x ->> 'starts_at')::timestamptz, left(trim(x ->> 'title'), 60), nullif(left(trim(coalesce(x ->> 'note', '')), 60), ''), nullif(x ->> 'cover_path', ''), nullif(x ->> 'capacity', '')::int, i,
        nullif(x ->> 'signups_open_at', '')::timestamptz, nullif(x ->> 'announce_at', '')::timestamptz, coalesce((x ->> 'signups_closed')::boolean, false), coalesce((x ->> 'hidden')::boolean, false))
      returning id into did;
    end if;
    keep := keep || did;
  end loop;
  delete from public.event_dates where event_id = e and not (id = any (keep));
  select min(starts_at) filter (where starts_at > now() - interval '3 hours'), max(starts_at) into first_at, last_at from public.event_dates where event_id = e;
  if last_at is not null then
    update public.events set starts_at = coalesce(first_at, last_at), ends_at = greatest(last_at, coalesce(first_at, last_at)) where id = e;
  end if;
end $$;
revoke all on function public.set_event_dates(uuid, jsonb) from public, anon;
grant execute on function public.set_event_dates(uuid, jsonb) to authenticated;

-- one switch on one date, for the host's quick controls on the event page
create or replace function public.set_date_switch(d uuid, what text, val boolean default null, at_ timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
declare ev uuid;
begin
  select event_id into ev from public.event_dates where id = d;
  if ev is null or not public.is_event_host(ev) then raise exception 'hosts only'; end if;
  if what = 'closed' then update public.event_dates set signups_closed = coalesce(val, not signups_closed) where id = d;
  elsif what = 'hidden' then update public.event_dates set hidden = coalesce(val, not hidden), announce_at = case when coalesce(val, not hidden) then announce_at else null end where id = d;
  elsif what = 'open_at' then update public.event_dates set signups_open_at = at_, signups_closed = false where id = d;
  elsif what = 'announce_at' then update public.event_dates set announce_at = at_, hidden = false where id = d;
  else raise exception 'unknown switch';
  end if;
end $$;
revoke all on function public.set_date_switch(uuid, text, boolean, timestamptz) from public, anon;
grant execute on function public.set_date_switch(uuid, text, boolean, timestamptz) to authenticated;

-- how many are going / waiting for each date of an event
create or replace function public.date_counts(e uuid) returns table (date_id uuid, going int, waitlist int)
language sql stable security definer set search_path = public as $$
  select d.id, count(*) filter (where r.status = 'going')::int, count(*) filter (where r.status = 'waitlist')::int
    from public.event_dates d join public.events ev on ev.id = d.event_id and ev.school_id = public.my_school()
    left join public.event_date_rsvps r on r.date_id = d.id
   where d.event_id = e group by d.id
$$;
revoke all on function public.date_counts(uuid) from public, anon;
grant execute on function public.date_counts(uuid) to authenticated;

-- combine events you already posted into one series: the others become dates of `keep` (their name, time, picture and
-- seat limit come along, and everyone going moves over), then they're closed and point at the series.
create or replace function public.merge_events(keep uuid, others uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare k public.events; o public.events; did uuid; pos int; moved int := 0;
begin
  select * into k from public.events where id = keep;
  if k.id is null or not public.is_event_host(keep) then raise exception 'hosts only'; end if;
  if array_length(others, 1) is null or array_length(others, 1) > 20 then raise exception 'pick up to 20 events'; end if;
  select coalesce(max(position), 0) into pos from public.event_dates where event_id = keep;
  -- the event itself becomes the first date if it had none
  if pos = 0 then
    insert into public.event_dates (event_id, starts_at, title, cover_path, capacity, position)
    values (keep, k.starts_at, left(k.title, 60), k.cover_path, k.capacity, 1) returning id into did;
    insert into public.event_date_rsvps (date_id, user_id, status)
      select did, user_id, 'going' from public.event_rsvps where event_id = keep and status = 'going' on conflict do nothing;
    pos := 1;
  end if;
  for o in select * from public.events where id = any (others) and id <> keep and merged_into is null loop
    if not public.is_event_host(o.id) then raise exception 'you can only combine events you host'; end if;
    if exists (select 1 from public.event_dates where event_id = o.id) then raise exception '% already has several dates', o.title; end if;
    pos := pos + 1;
    insert into public.event_dates (event_id, starts_at, title, cover_path, capacity, position)
    values (keep, o.starts_at, left(o.title, 60), o.cover_path, o.capacity, pos) returning id into did;
    insert into public.event_date_rsvps (date_id, user_id, status)
      select did, user_id, 'going' from public.event_rsvps where event_id = o.id and status = 'going' on conflict do nothing;
    insert into public.event_rsvps (event_id, user_id, status)
      select keep, user_id, status from public.event_rsvps where event_id = o.id and status in ('saved', 'going')
    on conflict (event_id, user_id) do update set status = case when excluded.status = 'going' then 'going'::public.rsvp_status else public.event_rsvps.status end;
    update public.events set status = 'cancelled', merged_into = keep where id = o.id;
    moved := moved + 1;
  end loop;
  perform 1;
  update public.events set starts_at = coalesce((select min(starts_at) from public.event_dates where event_id = keep and starts_at > now() - interval '3 hours'), starts_at),
    ends_at = (select max(starts_at) from public.event_dates where event_id = keep) where id = keep;
  return moved;
end $$;
revoke all on function public.merge_events(uuid, uuid[]) from public, anon;
grant execute on function public.merge_events(uuid, uuid[]) to authenticated;
