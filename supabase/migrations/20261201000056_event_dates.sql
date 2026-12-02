-- One post, several dates: a season of ski trips, a run of rehearsals, weekly open nights.
-- The event keeps its page, cover and people; each date under it has its own name, note, seat limit and sign-ups.
create table public.event_dates (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  starts_at  timestamptz not null,
  title      text not null check (char_length(title) between 1 and 60),
  note       text check (char_length(note) <= 60),
  cover_path text,
  capacity   integer check (capacity is null or capacity > 0),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index on public.event_dates (event_id, starts_at);
alter table public.event_dates enable row level security;
-- whoever can see the event can see its dates (the events policy decides that)
create policy event_dates_read on public.event_dates for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy event_dates_write on public.event_dates for all to authenticated
  using (public.is_event_host(event_id)) with check (public.is_event_host(event_id));

create table public.event_date_rsvps (
  date_id     uuid not null references public.event_dates (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'going' check (status in ('going', 'waitlist')),
  group_optin boolean not null default false,      -- "put me in a group" where the org makes its own groups
  group_label text check (char_length(group_label) <= 30),   -- set by an officer
  created_at  timestamptz not null default now(),
  primary key (date_id, user_id)
);
create index on public.event_date_rsvps (user_id);
alter table public.event_date_rsvps enable row level security;
create policy event_date_rsvps_read on public.event_date_rsvps for select to authenticated
  using (exists (select 1 from public.event_dates d where d.id = date_id) and not public.is_blocked_between(auth.uid(), user_id));

-- sign up for one date, or step back out. A full date puts you on its waitlist; when someone going steps out,
-- the first person waiting gets the seat and is told.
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
  if ev.signups_close_at is not null and ev.signups_close_at < now() then raise exception 'sign-ups are closed'; end if;
  if dt.starts_at < now() - interval '3 hours' then raise exception 'that date has passed'; end if;
  select count(*) into n from public.event_date_rsvps where date_id = d and status = 'going';
  st := case when dt.capacity is not null and n >= dt.capacity then 'waitlist' else 'going' end;
  insert into public.event_date_rsvps (date_id, user_id, status) values (d, me, st);
  -- going to any of its dates counts as going to the event, so it shows in your week and to your friends
  insert into public.event_rsvps (event_id, user_id, status) values (ev.id, me, 'going')
  on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
  return st;
end $$;
revoke all on function public.date_rsvp(uuid, boolean) from public, anon;
grant execute on function public.date_rsvp(uuid, boolean) to authenticated;

-- the host sets all the dates at once: [{starts_at, title, note, cover_path, capacity}]. Dates that are kept keep their sign-ups.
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
        cover_path = nullif(x ->> 'cover_path', ''), capacity = nullif(x ->> 'capacity', '')::int, position = i where id = did;
    else
      insert into public.event_dates (event_id, starts_at, title, note, cover_path, capacity, position)
      values (e, (x ->> 'starts_at')::timestamptz, left(trim(x ->> 'title'), 60), nullif(left(trim(coalesce(x ->> 'note', '')), 60), ''), nullif(x ->> 'cover_path', ''), nullif(x ->> 'capacity', '')::int, i)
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

-- ---------- the sample: Ski & Snowboard's season of trips ----------
do $$
declare base text := 'https://rallyu.app/demo/'; og uuid; own uuid; sch uuid; ev uuid; yr int := extract(year from now())::int; r record;
begin
  select o.id, o.created_by, o.school_id into og, own, sch from public.orgs o where o.slug = 'demo-ski' limit 1;
  if og is null or exists (select 1 from public.events where org_id = og and title = 'Ski trips this season') then return; end if;
  insert into public.events (school_id, org_id, title, description, starts_at, location_name, cover_path, created_by, created_at)
  values (sch, og, 'Ski trips this season', 'Beginner nights are open to all students. Sign up for one trip or all of them.', now() + interval '10 days', 'bus from the Union', base || 'skitrips.jpg', own, now() - interval '1 day')
  returning id into ev;
  -- the same five dates the flyer shows
  for r in select * from (values
    (1, '2026-12-12', 'Killington', 'ikon pass', 'tree', 44), (2, '2027-01-23', 'Jiminy Peak', 'beginner night', 'sunset', 40), (3, '2027-01-30', 'Gore Mountain', null, 'river', 44),
    (4, '2027-02-06', 'Catamount', 'beginner night', 'leaves', 40), (5, '2027-02-20', 'Sugarbush', 'ikon pass', 'jump', 44)
  ) as v(pos, day, title, note, img, cap) loop
    insert into public.event_dates (event_id, starts_at, title, note, cover_path, capacity, position)
    values (ev, (r.day || ' 07:00:00 America/New_York')::timestamptz, r.title, r.note, base || r.img || '.jpg', r.cap, r.pos);
  end loop;
  update public.events e set starts_at = (select min(starts_at) from public.event_dates where event_id = ev), ends_at = (select max(starts_at) from public.event_dates where event_id = ev) where e.id = ev;
  -- a few of the demo crew have saved it or are going
  insert into public.event_rsvps (event_id, user_id, status)
  select ev, p.id, case when row_number() over (order by p.id) % 3 = 0 then 'going'::public.rsvp_status else 'saved'::public.rsvp_status end
    from public.profiles p where p.school_email like 'demo.%' and p.school_id = sch limit 14
  on conflict do nothing;
  insert into public.event_date_rsvps (date_id, user_id)
  select d.id, r2.user_id from public.event_dates d join public.event_rsvps r2 on r2.event_id = ev and r2.status = 'going' where d.event_id = ev and d.position <= 2
  on conflict do nothing;
end $$;
