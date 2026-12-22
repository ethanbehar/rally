-- Paying for a booked service through rally. When you book you can pay from your rally balance: the money is held, the
-- provider is paid a day after the appointment (or as soon as you say it happened), and a cancelled booking gives it
-- back. rally keeps 10% of a paid booking (at least 50 cents), taken from the provider's side. Paying the provider
-- directly still works and costs nothing. (Paying by card needs Stripe; until then only a balance can pay.)
-- Also: two things a listing was missing, the provider's experience and what's included.
alter table public.service_slots add column if not exists paid_cents int not null default 0;
alter table public.service_slots add column if not exists fee_cents int not null default 0;
alter table public.service_slots add column if not exists released_at timestamptz;
alter table public.services add column if not exists experience text check (char_length(experience) <= 240);
alter table public.services add column if not exists includes text[] not null default '{}' check (coalesce(array_length(includes, 1), 0) <= 6);

create or replace function public.service_fee_cents(price int) returns int language sql immutable as $$
  select case when coalesce(price, 0) <= 0 then 0 else greatest(50, round(price * 0.10)::int) end $$;

drop function if exists public.book_slot(uuid, text);
create or replace function public.book_slot(slot uuid, note text default null, pay boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare sv public.services; sl public.service_slots; t uuid; me uuid := auth.uid(); bal int;
begin
  select * into sl from public.service_slots where id = slot for update;
  select * into sv from public.services where id = sl.service_id and school_id = public.my_school() and active;
  if sv.id is null then raise exception 'that opening isn''t available'; end if;
  if sv.provider_id = me then raise exception 'that''s your own service'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if public.is_blocked_between(me, sv.provider_id) then raise exception 'that opening isn''t available'; end if;
  if sl.booked_by is not null then raise exception 'someone just took that time'; end if;
  if sl.starts_at < now() then raise exception 'that time has passed'; end if;
  if pay and sv.price_cents > 0 then
    select coalesce(sum(amount_cents) filter (where kind in ('task_earning', 'payout', 'adjustment')), 0) into bal from public.ledger_entries where user_id = me;
    if bal < sv.price_cents then raise exception 'not enough in your rally balance · pay them directly instead'; end if;
    insert into public.ledger_entries (user_id, amount_cents, kind, note) values (me, -sv.price_cents, 'adjustment', 'held for ' || sv.title);
  end if;
  update public.service_slots set booked_by = me, booked_at = now(), note = book_slot.note,
    paid_cents = case when pay then sv.price_cents else 0 end, fee_cents = case when pay then public.service_fee_cents(sv.price_cents) else 0 end, released_at = null
    where id = slot;
  t := public.start_dm(sv.provider_id);
  perform public.system_message(t, (select full_name from public.profiles where id = me) || ' booked ' || sv.title || case when pay and sv.price_cents > 0 then ' · paid, held by rally' else '' end,
    jsonb_build_object('type', 'booking', 'service_id', sv.id, 'slot_id', slot, 'starts_at', sl.starts_at));
  insert into public.notifications (user_id, kind, title, link)
  values (sv.provider_id, 'booking', (select full_name from public.profiles where id = me) || ' booked ' || sv.title, '/chat/' || t);
  return t;
end $$;
grant execute on function public.book_slot(uuid, text, boolean) to authenticated;

-- the provider gets the held money, less rally's part. not callable from the app
create or replace function public.release_booking_internal(slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sl public.service_slots; sv public.services;
begin
  select * into sl from public.service_slots where id = slot for update;
  if sl.booked_by is null or sl.paid_cents <= 0 or sl.released_at is not null then return; end if;
  select * into sv from public.services where id = sl.service_id;
  insert into public.ledger_entries (user_id, amount_cents, kind, note) values (sv.provider_id, sl.paid_cents - sl.fee_cents, 'task_earning', 'booking · ' || sv.title);
  update public.service_slots set released_at = now() where id = slot;
  insert into public.notifications (user_id, kind, title, link)
  values (sv.provider_id, 'booking', '$' || trim(to_char((sl.paid_cents - sl.fee_cents) / 100.0, 'FM999990.00')) || ' from your booking is in your balance', '/service/' || sv.id);
end $$;
revoke execute on function public.release_booking_internal(uuid) from public, anon, authenticated;

-- "it happened": the person who booked lets the money go early
create or replace function public.confirm_booking(slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sl public.service_slots;
begin
  select * into sl from public.service_slots where id = slot;
  if sl.booked_by is distinct from auth.uid() then raise exception 'booking not found'; end if;
  if sl.starts_at > now() then raise exception 'you can confirm once it has started'; end if;
  perform public.release_booking_internal(slot);
end $$;
grant execute on function public.confirm_booking(uuid) to authenticated;

create or replace function public.cancel_booking(slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sv public.services; sl public.service_slots; me uuid := auth.uid(); other uuid;
begin
  select * into sl from public.service_slots where id = slot for update;
  select * into sv from public.services where id = sl.service_id;
  if sl.booked_by is null or me not in (sl.booked_by, sv.provider_id) then raise exception 'booking not found'; end if;
  if sl.released_at is not null then raise exception 'this one is already paid out'; end if;
  other := case when me = sv.provider_id then sl.booked_by else sv.provider_id end;
  if sl.paid_cents > 0 then
    insert into public.ledger_entries (user_id, amount_cents, kind, note) values (sl.booked_by, sl.paid_cents, 'adjustment', 'booking cancelled · ' || sv.title);
  end if;
  update public.service_slots set booked_by = null, booked_at = null, note = null, paid_cents = 0, fee_cents = 0 where id = slot;
  insert into public.notifications (user_id, kind, title, link)
  values (other, 'booking', (select full_name from public.profiles where id = me) || ' cancelled ' || sv.title, '/service/' || sv.id);
end $$;

-- a day after the appointment ends, the held money goes to the provider by itself
create or replace function public.release_due_bookings() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select sl.id from public.service_slots sl join public.services sv on sv.id = sl.service_id
           where sl.booked_by is not null and sl.paid_cents > 0 and sl.released_at is null
             and sl.starts_at + make_interval(mins => sv.duration_min) + interval '24 hours' < now() loop
    perform public.release_booking_internal(r.id); n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.release_due_bookings() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-bookings-release', '9,39 * * * *', 'select public.release_due_bookings()');
  end if;
end $$;
