-- Creators: a request form anyone can fill in, and a tracker for the creator (Dec 29, from a customer-discovery
-- interview with a DJ: she pushes people out of DMs into a form so the details are kept in one place, and built her
-- own small tracker because gigs across DMs and a calendar get messy).
--  1. Someone without a rally account (a client from Instagram) can send a booking request from the creator's public
--     page: their name and how to reach them, plus the same details as before. It lands in the creator's tracker.
--  2. The tracker: every request and gig in one list, with a status (new, booked, done, passed), the price agreed,
--     paid or not, and a private note. A creator can add a gig that was arranged somewhere else.
alter table public.creator_requests alter column requester_id drop not null;
alter table public.creator_requests
  add column if not exists guest_name text check (guest_name is null or char_length(guest_name) <= 80),
  add column if not exists guest_contact text check (guest_contact is null or char_length(guest_contact) <= 120),
  add column if not exists price text check (price is null or char_length(price) <= 40),          -- what was agreed, in the creator's words
  add column if not exists paid_at timestamptz,
  add column if not exists creator_note text check (creator_note is null or char_length(creator_note) <= 1000),
  add column if not exists manual boolean not null default false,                                 -- the creator added it themselves
  add column if not exists done_at timestamptz;
alter table public.creator_requests drop constraint if exists creator_requests_status_check;
alter table public.creator_requests add constraint creator_requests_status_check check (status in ('requested', 'booked', 'done', 'passed'));
alter table public.creator_requests drop constraint if exists creator_requests_someone;
alter table public.creator_requests add constraint creator_requests_someone check (requester_id is not null or manual or (guest_name is not null and guest_contact is not null));

-- 1. the form for someone with no account
create or replace function public.request_booking_guest(handle_ text, name_ text, contact_ text, day date default null, event_type text default null,
  location text default null, hours text default null, budget text default null, note text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare c creators; nm text := nullif(left(btrim(coalesce(name_, '')), 80), ''); ct text := nullif(left(btrim(coalesce(contact_, '')), 120), '');
begin
  select * into c from creators where lower(handle) = lower(btrim(coalesce(handle_, ''))) and active;
  if c.user_id is null then raise exception 'they aren''t taking bookings right now'; end if;
  if nm is null or char_length(nm) < 2 then raise exception 'add your name'; end if;
  if ct is null or char_length(ct) < 5 then raise exception 'add an email, a phone number or an instagram so they can reply'; end if;
  if day is not null and day < current_date then raise exception 'that date has passed'; end if;
  if day is not null and coalesce((select state from creator_dates d where d.user_id = c.user_id and d.day = request_booking_guest.day), public.creator_day_default(day, c.weekdays_open)) = 'booked' then
    raise exception 'they''re already booked that day'; end if;
  -- no account means no per-person limit, so the limits are per creator: 20 a day from guests, and the same contact once a day
  if (select count(*) from creator_requests q where q.creator_id = c.user_id and q.requester_id is null and not q.manual and q.created_at > now() - interval '1 day') >= 20 then
    raise exception 'they''ve had a lot of requests today · try again tomorrow'; end if;
  if exists (select 1 from creator_requests q where q.creator_id = c.user_id and lower(q.guest_contact) = lower(ct) and q.created_at > now() - interval '1 day') then
    raise exception 'you''ve already sent them a request today'; end if;
  insert into creator_requests (creator_id, requester_id, guest_name, guest_contact, day, event_type, location, hours, budget, note)
  values (c.user_id, null, nm, ct, day, nullif(left(trim(coalesce(event_type, '')), 60), ''), nullif(left(trim(coalesce(location, '')), 80), ''),
          nullif(left(trim(coalesce(hours, '')), 40), ''), nullif(left(trim(coalesce(budget, '')), 40), ''), nullif(left(trim(coalesce(note, '')), 500), ''));
  insert into notifications (user_id, kind, title, body, link)
  values (c.user_id, 'booking', nm || ' asked to book you' || case when day is not null then ' · ' || lower(to_char(day, 'Dy, Mon FMDD')) else '' end, 'from your page · reply at ' || ct, '/gigs');
  return true;
end $$;
revoke all on function public.request_booking_guest(text, text, text, date, text, text, text, text, text) from public;
grant execute on function public.request_booking_guest(text, text, text, date, text, text, text, text, text) to anon, authenticated;

-- 2. the tracker
create or replace function public.creator_gigs() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'status', q.status, 'day', q.day, 'event_type', q.event_type, 'location', q.location,
      'hours', q.hours, 'budget', q.budget, 'note', q.note, 'price', q.price, 'paid', q.paid_at is not null, 'creator_note', q.creator_note,
      'manual', q.manual, 'thread_id', q.thread_id, 'created_at', q.created_at,
      'name', coalesce(p.full_name, q.guest_name, 'someone'), 'avatar_path', p.avatar_path, 'user_id', p.id, 'contact', q.guest_contact)
    order by q.day nulls last, q.created_at desc), '[]'::jsonb)
  from creator_requests q left join profiles p on p.id = q.requester_id
  where q.creator_id = auth.uid() $$;

create or replace function public.gig_save(id_ uuid, patch jsonb) returns void language plpgsql security definer set search_path = public as $$
declare q creator_requests; st text; d date;
begin
  select * into q from creator_requests where id = id_ and creator_id = auth.uid() for update;
  if q.id is null then raise exception 'that gig isn''t yours'; end if;
  st := coalesce(patch ->> 'status', q.status);
  if st not in ('requested', 'booked', 'done', 'passed') then raise exception 'unknown status'; end if;
  -- booking someone with an account goes through the same door as before (it tells them and marks the chat)
  if st = 'booked' and q.status = 'requested' and q.requester_id is not null then perform public.mark_booked(q.id); end if;
  d := case when patch ? 'day' then nullif(patch ->> 'day', '')::date else q.day end;
  update creator_requests set
    status = st,
    booked_at = case when st = 'booked' and booked_at is null then now() else booked_at end,
    done_at = case when st = 'done' and done_at is null then now() when st <> 'done' then null else done_at end,
    day = d,
    price = case when patch ? 'price' then nullif(left(btrim(patch ->> 'price'), 40), '') else price end,
    creator_note = case when patch ? 'creator_note' then nullif(left(btrim(patch ->> 'creator_note'), 1000), '') else creator_note end,
    paid_at = case when patch ? 'paid' then case when (patch ->> 'paid')::boolean then coalesce(paid_at, now()) else null end else paid_at end,
    event_type = case when q.manual and patch ? 'event_type' then nullif(left(btrim(patch ->> 'event_type'), 60), '') else event_type end,
    location = case when q.manual and patch ? 'location' then nullif(left(btrim(patch ->> 'location'), 80), '') else location end,
    hours = case when q.manual and patch ? 'hours' then nullif(left(btrim(patch ->> 'hours'), 40), '') else hours end,
    guest_name = case when q.manual and patch ? 'name' then nullif(left(btrim(patch ->> 'name'), 80), '') else guest_name end
  where id = q.id;
  -- the public calendar follows: a booked or finished gig holds its day, a passed one lets it go
  if d is not null and st in ('booked', 'done') then
    insert into creator_dates (user_id, day, state) values (q.creator_id, d, 'booked') on conflict (user_id, day) do update set state = 'booked';
  elsif q.day is not null and st = 'passed' and q.status = 'booked'
        and not exists (select 1 from creator_requests o where o.creator_id = q.creator_id and o.day = q.day and o.id <> q.id and o.status in ('booked', 'done')) then
    delete from creator_dates where user_id = q.creator_id and day = q.day and state = 'booked';
  end if;
end $$;

create or replace function public.gig_add(patch jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare r uuid; d date := nullif(patch ->> 'day', '')::date;
begin
  if not exists (select 1 from creators where user_id = auth.uid()) then raise exception 'set up your booking page first'; end if;
  if (select count(*) from creator_requests where creator_id = auth.uid() and manual and created_at > now() - interval '1 day') >= 50 then raise exception 'that''s a lot for one day'; end if;
  insert into creator_requests (creator_id, requester_id, manual, guest_name, guest_contact, day, event_type, location, hours, price, creator_note, status, booked_at)
  values (auth.uid(), null, true, nullif(left(btrim(coalesce(patch ->> 'name', '')), 80), ''), nullif(left(btrim(coalesce(patch ->> 'contact', '')), 120), ''), d,
          nullif(left(btrim(coalesce(patch ->> 'event_type', '')), 60), ''), nullif(left(btrim(coalesce(patch ->> 'location', '')), 80), ''),
          nullif(left(btrim(coalesce(patch ->> 'hours', '')), 40), ''), nullif(left(btrim(coalesce(patch ->> 'price', '')), 40), ''),
          nullif(left(btrim(coalesce(patch ->> 'creator_note', '')), 1000), ''), 'booked', now()) returning id into r;
  if d is not null then insert into creator_dates (user_id, day, state) values (auth.uid(), d, 'booked') on conflict (user_id, day) do update set state = 'booked'; end if;
  return r;
end $$;

create or replace function public.gig_remove(id_ uuid) returns void language plpgsql security definer set search_path = public as $$
declare q creator_requests;
begin
  -- only a gig the creator typed in themselves can be deleted; a real request is kept (pass on it instead)
  delete from creator_requests where id = id_ and creator_id = auth.uid() and manual returning * into q;
  if q.id is null then raise exception 'only gigs you added yourself can be removed'; end if;
  if q.day is not null and not exists (select 1 from creator_requests o where o.creator_id = q.creator_id and o.day = q.day and o.status in ('booked', 'done')) then
    delete from creator_dates where user_id = q.creator_id and day = q.day and state = 'booked';
  end if;
end $$;

revoke all on function public.creator_gigs(), public.gig_save(uuid, jsonb), public.gig_add(jsonb), public.gig_remove(uuid) from anon, public;
grant execute on function public.creator_gigs(), public.gig_save(uuid, jsonb), public.gig_add(jsonb), public.gig_remove(uuid) to authenticated;
