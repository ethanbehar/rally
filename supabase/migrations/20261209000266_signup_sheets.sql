-- Sign-up sheets that run a trip: a waitlist that moves on its own, waivers, and the trip sheet.
--  · full event: signing up puts you on the waitlist instead of failing. When someone with a spot drops, the next
--    person is offered it and has 12 hours to take it; after that it goes to the next. (Offers are checked whenever
--    anyone touches the sheet, so no background job is needed.)
--  · a waiver: the host writes it; signing up means typing your name under it. The time and name are kept.
--  · a trip: sign-ups also give an emergency contact; hosts put people on buses, and send the trip sheet (names,
--    buses, waivers, emergency contacts) to campus safety or whoever needs it.
alter table public.events add column if not exists waiver text check (char_length(waiver) <= 3000);
alter table public.events add column if not exists trip jsonb;   -- {buses: [{name, seats}], safety_email}
alter table public.event_signups add column if not exists waitlisted boolean not null default false;
alter table public.event_signups add column if not exists offered_at timestamptz;
alter table public.event_signups add column if not exists waiver_name text check (char_length(waiver_name) <= 80);
alter table public.event_signups add column if not exists waiver_at timestamptz;
alter table public.event_signups add column if not exists emergency text check (char_length(emergency) <= 120);
alter table public.event_signups add column if not exists bus text check (char_length(bus) <= 40);

-- spots taken: people going, plus a spot held for someone who's been offered it
create or replace function public.event_taken(e uuid) returns int language sql stable security definer set search_path = public as $$
  select (select count(*) from event_rsvps where event_id = e and status = 'going')::int
       + (select count(*) from event_signups where event_id = e and waitlisted and offered_at > now() - interval '12 hours')::int
$$;

-- move the waitlist along: drop offers nobody took in 12 hours, then offer open spots to the next in line
create or replace function public.signup_tick(e uuid) returns void language plpgsql security definer set search_path = public as $$
declare ev events; nxt record; t text;
begin
  select * into ev from events where id = e;
  if ev.id is null or ev.capacity is null then return; end if;
  for nxt in select user_id from event_signups where event_id = e and waitlisted and offered_at <= now() - interval '12 hours' loop
    delete from event_signups where event_id = e and user_id = nxt.user_id;
    perform public.notify(nxt.user_id, 'event', 'the spot went to the next person', '/event/' || e, ev.title || ' · you didn''t take it within 12 hours');
  end loop;
  if ev.starts_at < now() then return; end if;
  while public.event_taken(e) < ev.capacity loop
    select user_id into nxt from event_signups where event_id = e and waitlisted and offered_at is null order by created_at limit 1;
    exit when nxt.user_id is null;
    update event_signups set offered_at = now() where event_id = e and user_id = nxt.user_id;
    perform public.notify(nxt.user_id, 'event', 'a spot opened up · it''s yours for 12 hours', '/event/' || e, ev.title || ' · take it before it goes to the next person');
  end loop;
end $$;

drop function if exists public.sign_up(uuid, text, boolean, boolean);
create or replace function public.sign_up(e uuid, note text default null, first_time boolean default false, can_message boolean default true,
  waiver_name text default null, emergency text default null) returns text
language plpgsql security definer set search_path = public as $$
declare ev events; mine event_signups; full_ boolean; res text;
begin
  select * into ev from events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if ev.signups_close_at is not null and ev.signups_close_at < now() then raise exception 'sign-ups are closed'; end if;
  if ev.waiver is not null and nullif(trim(coalesce(sign_up.waiver_name, '')), '') is null then raise exception 'type your name to agree to the waiver'; end if;
  if ev.trip is not null and nullif(trim(coalesce(sign_up.emergency, '')), '') is null then raise exception 'add an emergency contact for the trip'; end if;
  perform public.signup_tick(e);
  select * into mine from event_signups where event_id = e and user_id = auth.uid();
  -- already going, or taking an offered spot: no capacity check
  if exists (select 1 from event_rsvps where event_id = e and user_id = auth.uid() and status = 'going') or (mine.waitlisted and mine.offered_at > now() - interval '12 hours') then
    full_ := false;
  else
    full_ := ev.capacity is not null and public.event_taken(e) >= ev.capacity;
  end if;
  insert into event_signups (event_id, user_id, note, first_time, can_message, waitlisted, offered_at, waiver_name, waiver_at, emergency)
  values (e, auth.uid(), nullif(left(trim(coalesce(sign_up.note, '')), 400), ''), coalesce(sign_up.first_time, false), coalesce(sign_up.can_message, true),
          full_, null, case when ev.waiver is not null then left(trim(sign_up.waiver_name), 80) end, case when ev.waiver is not null then now() end, left(nullif(trim(coalesce(sign_up.emergency, '')), ''), 120))
  on conflict (event_id, user_id) do update set note = excluded.note, first_time = excluded.first_time, can_message = excluded.can_message,
    waitlisted = excluded.waitlisted, offered_at = case when excluded.waitlisted then event_signups.offered_at end,
    waiver_name = coalesce(excluded.waiver_name, event_signups.waiver_name), waiver_at = coalesce(event_signups.waiver_at, excluded.waiver_at),
    emergency = coalesce(excluded.emergency, event_signups.emergency);
  if full_ then
    insert into event_rsvps (event_id, user_id, status) values (e, auth.uid(), 'saved') on conflict (event_id, user_id) do nothing;
    res := 'waitlist';
  else
    insert into event_rsvps (event_id, user_id, status) values (e, auth.uid(), 'going')
    on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
    res := 'going';
  end if;
  return res;
end $$;

create or replace function public.cancel_signup(e uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.event_guests where event_id = e and host_user_id = auth.uid();
  delete from public.event_signups where event_id = e and user_id = auth.uid();
  delete from public.event_rsvps where event_id = e and user_id = auth.uid();
  perform public.signup_tick(e);
end $$;

-- a spot also frees when someone just un-going's from the event
create or replace function public.rsvp_frees_spot() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'going' and (tg_op = 'DELETE' or new.status <> 'going') and exists (select 1 from events where id = old.event_id and capacity is not null) then
    perform public.signup_tick(old.event_id);
  end if;
  return null;
end $$;
drop trigger if exists rsvp_frees_spot on public.event_rsvps;
create trigger rsvp_frees_spot after update of status or delete on public.event_rsvps for each row execute function public.rsvp_frees_spot();

-- where I stand on a sheet (and the waitlist line)
create or replace function public.my_signup_state(e uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare s event_signups;
begin
  perform public.signup_tick(e);
  select * into s from event_signups where event_id = e and user_id = auth.uid();
  if s.event_id is null then return null; end if;
  return jsonb_build_object('waitlisted', s.waitlisted, 'offered_until', case when s.offered_at is not null then s.offered_at + interval '12 hours' end,
    'place', case when s.waitlisted then (select count(*) from event_signups w where w.event_id = e and w.waitlisted and w.created_at <= s.created_at) end,
    'waiver_at', s.waiver_at, 'bus', s.bus);
end $$;

-- the host's sheet: everyone, in order, with what they agreed to, what they paid, their bus and whether they came
create or replace function public.signup_sheet(e uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare ev events;
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  perform public.signup_tick(e);
  select * into ev from events where id = e;
  return jsonb_build_object('capacity', ev.capacity, 'waiver', ev.waiver, 'trip', ev.trip, 'ticket_cents', ev.ticket_cents, 'title', ev.title, 'starts_at', ev.starts_at,
    'rows', coalesce((select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'class_year', p.class_year, 'email', p.school_email,
        'note', s.note, 'first_time', s.first_time, 'waitlisted', s.waitlisted, 'offered_until', case when s.offered_at is not null then s.offered_at + interval '12 hours' end,
        'waiver_name', s.waiver_name, 'waiver_at', s.waiver_at, 'emergency', s.emergency, 'bus', s.bus, 'at', s.created_at,
        'paid', (select c.status from org_charges c where c.event_id = e and c.user_id = s.user_id),
        'came', (select r.checked_in_at is not null from event_rsvps r where r.event_id = e and r.user_id = s.user_id)) order by s.waitlisted, s.created_at)
      from event_signups s join profiles p on p.id = s.user_id where s.event_id = e), '[]'));
end $$;

create or replace function public.signup_set_bus(e uuid, u uuid, bus_ text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  update event_signups set bus = nullif(left(trim(coalesce(bus_, '')), 40), '') where event_id = e and user_id = u;
end $$;

-- hosts set the waiver and the trip details (buses, who gets the trip sheet)
create or replace function public.event_trip_save(e uuid, waiver_ text, trip_ jsonb) returns void language plpgsql security definer set search_path = public as $$
declare clean jsonb;
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  if trip_ is not null and jsonb_typeof(trip_) = 'object' then
    clean := jsonb_build_object(
      'buses', coalesce((select jsonb_agg(jsonb_build_object('name', left(trim(b ->> 'name'), 40), 'seats', least(greatest(coalesce((b ->> 'seats')::int, 0), 0), 200)))
                         from (select b from jsonb_array_elements(coalesce(trip_ -> 'buses', '[]')) b where nullif(trim(b ->> 'name'), '') is not null limit 12) x), '[]'),
      'safety_email', case when trip_ ->> 'safety_email' ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then left(trip_ ->> 'safety_email', 200) end);
  end if;
  update events set waiver = nullif(left(trim(coalesce(waiver_, '')), 3000), ''), trip = clean where id = e;
end $$;

revoke all on function public.event_taken(uuid), public.signup_tick(uuid), public.sign_up(uuid, text, boolean, boolean, text, text), public.my_signup_state(uuid), public.signup_sheet(uuid),
  public.signup_set_bus(uuid, uuid, text), public.event_trip_save(uuid, text, jsonb) from anon, public;
grant execute on function public.sign_up(uuid, text, boolean, boolean, text, text), public.my_signup_state(uuid), public.signup_sheet(uuid), public.signup_set_bus(uuid, uuid, text),
  public.event_trip_save(uuid, text, jsonb) to authenticated;

-- "going" straight from the event respects spots held for someone on the waitlist
create or replace function public.rsvp(e uuid, st rsvp_status) returns void
language plpgsql security definer set search_path = public as $$
declare ev public.events; taken int;
begin
  select * into ev from public.events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if st = 'going' and ev.capacity is not null and not exists (select 1 from public.event_rsvps where event_id = e and user_id = auth.uid() and status = 'going') then
    taken := public.event_taken(e);
    if taken >= ev.capacity then raise exception 'this one is full'; end if;
  end if;
  if st = 'going' and ev.signups_close_at is not null and ev.signups_close_at < now() then
    raise exception 'sign-ups are closed';
  end if;
  insert into public.event_rsvps (event_id, user_id, status) values (e, auth.uid(), st)
  on conflict (event_id, user_id) do update set status = excluded.status, updated_at = now();
end $$;
