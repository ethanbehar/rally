-- Local businesses: class spots sold to students (docs: "rally: local business playbook", Dec 22).
-- A studio gives rally the empty spots in its quieter classes. Students book and pay in the app at a student price,
-- rally keeps a quarter of each ticket, and the studio is sent the rest. The studio runs its side from a private page
-- on rallyu.app (no account, no download): classes, spots, who booked, check-in at the door, what it's owed.
-- Until card payments are live (Stripe, see docs/LAUNCH.md) a spot can only be paid from a rally balance, and what a
-- studio is owed is sent by hand and marked here by a mod.
-- Also: the fee on a student-run paid event is 3% + 50 cents, which only covers the card costs.

alter table public.schools add column if not exists tz text not null default 'America/New_York';

create or replace function public.ticket_fee_cents(amount int) returns int language sql immutable as $$
  select case when coalesce(amount, 0) <= 0 then 0 else round(amount * 0.03)::int + 50 end $$;
grant execute on function public.ticket_fee_cents(int) to anon, authenticated, service_role;

-- a business that wrote in from the "for businesses" page
create table if not exists public.business_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  business text not null check (char_length(business) between 2 and 80),
  name text not null check (char_length(name) between 2 and 80),
  email text not null check (char_length(email) between 5 and 120 and position('@' in email) > 1),
  phone text check (char_length(phone) <= 30),
  kind text check (char_length(kind) <= 40),
  near text check (char_length(near) <= 80),
  note text check (char_length(note) <= 600),
  handled_at timestamptz
);
alter table public.business_leads enable row level security;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  kind text not null default 'class' check (char_length(kind) <= 30),
  about text check (char_length(about) <= 400),
  address text check (char_length(address) <= 120),
  cover_path text check (char_length(cover_path) <= 300),
  contact_email text check (char_length(contact_email) <= 120),
  contact_phone text check (char_length(contact_phone) <= 30),
  status text not null default 'active' check (status in ('active', 'paused')),
  fee_pct int not null default 25 check (fee_pct between 0 and 60),
  portal_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  agreed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists businesses_school on public.businesses (school_id);
alter table public.businesses enable row level security;

create table if not exists public.biz_classes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 60),
  about text check (char_length(about) <= 300),
  cover_path text check (char_length(cover_path) <= 300),
  weekday int check (weekday between 0 and 6),           -- 0 = sunday; null = a one-off night
  start_time time,
  minutes int not null default 60 check (minutes between 15 and 480),
  normal_cents int not null check (normal_cents between 100 and 50000),
  price_cents int not null check (price_cents between 100 and 50000),
  spots int not null default 5 check (spots between 1 and 60),
  release_hours int not null default 12 check (release_hours between 0 and 72),
  first_visit_only boolean not null default true,
  active boolean not null default true,
  promoted boolean not null default false,
  created_at timestamptz not null default now(),
  check (price_cents <= normal_cents)
);
create index if not exists biz_classes_business on public.biz_classes (business_id);
alter table public.biz_classes enable row level security;

create table if not exists public.biz_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.biz_classes(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  starts_at timestamptz not null,
  spots int not null check (spots between 0 and 60),
  paused boolean not null default false,
  unique (class_id, starts_at)
);
create index if not exists biz_sessions_when on public.biz_sessions (business_id, starts_at);
alter table public.biz_sessions enable row level security;

create table if not exists public.biz_bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.biz_sessions(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  paid_cents int not null,
  fee_cents int not null,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  status text not null default 'booked' check (status in ('booked', 'cancelled', 'attended')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  checked_in_at timestamptz,
  unique (session_id, user_id)
);
create index if not exists biz_bookings_user on public.biz_bookings (user_id);
create index if not exists biz_bookings_business on public.biz_bookings (business_id);
alter table public.biz_bookings enable row level security;

-- money sent on to a business, marked by a mod
create table if not exists public.biz_payouts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  amount_cents int not null check (amount_cents > 0),
  note text check (char_length(note) <= 200),
  sent_by uuid references public.profiles(id) on delete set null,
  sent_at timestamptz not null default now()
);
alter table public.biz_payouts enable row level security;
-- every table here is read and written only through the functions below

-- ---------- the "for businesses" form (anyone, signed in or not) ----------
create or replace function public.business_lead(business text, name text, email text, phone text default null, kind text default null, near text default null, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(business_lead.email));
begin
  if char_length(trim(coalesce(business_lead.business, ''))) < 2 then raise exception 'add your business''s name'; end if;
  if char_length(trim(coalesce(business_lead.name, ''))) < 2 then raise exception 'add your name'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'that email doesn''t look right'; end if;
  if (select count(*) from business_leads l where l.email = e and l.created_at > now() - interval '1 day') >= 3 then raise exception 'we have your note · we''ll write back soon'; end if;
  if (select count(*) from business_leads l where l.created_at > now() - interval '1 hour') >= 40 then raise exception 'try again in a little while'; end if;
  insert into business_leads (business, name, email, phone, kind, near, note)
  values (trim(business_lead.business), trim(business_lead.name), e, nullif(trim(coalesce(business_lead.phone, '')), ''), nullif(trim(coalesce(business_lead.kind, '')), ''),
          nullif(trim(coalesce(business_lead.near, '')), ''), nullif(trim(coalesce(business_lead.note, '')), ''));
end $$;
grant execute on function public.business_lead(text, text, text, text, text, text, text) to anon, authenticated;

-- ---------- sessions: each weekly class gets its dates for the next two weeks ----------
create or replace function public.biz_make_sessions(only_class uuid default null) returns int
language plpgsql security definer set search_path = public as $$
declare c record; d date; at_ timestamptz; n int := 0; z text;
begin
  for c in select k.*, b.school_id from biz_classes k join businesses b on b.id = k.business_id
            where k.active and b.status = 'active' and k.weekday is not null and k.start_time is not null and (only_class is null or k.id = only_class) loop
    select coalesce(s.tz, 'America/New_York') into z from schools s where s.id = c.school_id;
    for d in select generate_series((now() at time zone z)::date, (now() at time zone z)::date + 14, interval '1 day')::date loop
      continue when extract(dow from d)::int <> c.weekday;
      at_ := (d + c.start_time) at time zone z;
      continue when at_ < now();
      insert into biz_sessions (class_id, business_id, starts_at, spots) values (c.id, c.business_id, at_, c.spots) on conflict do nothing;
      if found then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.biz_make_sessions(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-class-sessions', '17 */6 * * *', 'select public.biz_make_sessions()');
  end if;
end $$;

-- how many of a session's rally spots are taken
create or replace function public.biz_taken(s uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from biz_bookings b where b.session_id = s and b.status <> 'cancelled' $$;
revoke execute on function public.biz_taken(uuid) from public, anon, authenticated;

-- ---------- students ----------
-- what's coming up at your school: one row per session you could still book (or already did), promoted first
create or replace function public.classes_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'promoted')::boolean desc, x->>'starts_at'), '[]'::jsonb) from (
    select jsonb_build_object(
      'session_id', s.id, 'class_id', k.id, 'business_id', b.id, 'business', b.name, 'kind', b.kind, 'address', b.address,
      'title', k.title, 'about', k.about, 'cover_path', coalesce(k.cover_path, b.cover_path), 'starts_at', s.starts_at, 'minutes', k.minutes,
      'normal_cents', k.normal_cents, 'price_cents', k.price_cents, 'promoted', k.promoted, 'first_visit_only', k.first_visit_only,
      'left', greatest(0, s.spots - public.biz_taken(s.id)),
      'closes_at', s.starts_at - make_interval(hours => k.release_hours),
      'mine', (select m.status from biz_bookings m where m.session_id = s.id and m.user_id = auth.uid() and m.status <> 'cancelled'),
      'been', k.first_visit_only and exists (select 1 from biz_bookings m where m.business_id = b.id and m.user_id = auth.uid() and m.status <> 'cancelled' and m.session_id <> s.id),
      'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path)), '[]'::jsonb)
                    from biz_bookings m join profiles p on p.id = m.user_id
                   where m.session_id = s.id and m.status <> 'cancelled' and m.user_id <> auth.uid() and public.are_friends(auth.uid(), m.user_id))
    ) x
    from biz_sessions s join biz_classes k on k.id = s.class_id join businesses b on b.id = s.business_id
    where b.school_id = public.my_school() and b.status = 'active' and k.active and not s.paused
      and s.starts_at > now() and s.starts_at < now() + interval '15 days'
      and (s.starts_at - make_interval(hours => k.release_hours) > now()
           or exists (select 1 from biz_bookings m where m.session_id = s.id and m.user_id = auth.uid() and m.status <> 'cancelled'))
  ) q $$;
grant execute on function public.classes_list() to authenticated;

create or replace function public.business_page(b uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', x.id, 'name', x.name, 'kind', x.kind, 'about', x.about, 'address', x.address, 'cover_path', x.cover_path,
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'title', k.title, 'about', k.about, 'cover_path', k.cover_path, 'minutes', k.minutes,
        'normal_cents', k.normal_cents, 'price_cents', k.price_cents, 'weekday', k.weekday, 'start_time', k.start_time, 'first_visit_only', k.first_visit_only) order by k.created_at), '[]'::jsonb)
      from biz_classes k where k.business_id = x.id and k.active))
  from businesses x where x.id = b and x.school_id = public.my_school() and x.status = 'active' $$;
grant execute on function public.business_page(uuid) to authenticated;

-- book and pay for a spot. the money is taken from your rally balance now
create or replace function public.book_class(session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s biz_sessions; k biz_classes; b businesses; me uuid := auth.uid(); bal int; fee int; r biz_bookings;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into s from biz_sessions where id = session for update;
  select * into k from biz_classes where id = s.class_id;
  select * into b from businesses where id = s.business_id;
  if s.id is null or b.school_id is distinct from public.my_school() or b.status <> 'active' or not k.active or s.paused then raise exception 'that class isn''t open'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if s.starts_at - make_interval(hours => k.release_hours) <= now() then raise exception 'student spots for this one have closed'; end if;
  if exists (select 1 from biz_bookings m where m.session_id = s.id and m.user_id = me and m.status <> 'cancelled') then raise exception 'you''re already booked'; end if;
  if k.first_visit_only and exists (select 1 from biz_bookings m where m.business_id = b.id and m.user_id = me and m.status <> 'cancelled') then
    raise exception 'the student price is for your first visit to %', b.name; end if;
  if public.biz_taken(s.id) >= s.spots then raise exception 'the student spots are gone'; end if;
  select coalesce(sum(amount_cents) filter (where kind in ('task_earning', 'payout', 'adjustment')), 0) into bal from ledger_entries where user_id = me;
  if bal < k.price_cents then raise exception 'not enough in your rally balance yet · card payments are coming'; end if;
  fee := round(k.price_cents * b.fee_pct / 100.0)::int;
  insert into ledger_entries (user_id, amount_cents, kind, note) values (me, -k.price_cents, 'adjustment', k.title || ' at ' || b.name);
  delete from biz_bookings where session_id = s.id and user_id = me and status = 'cancelled';
  insert into biz_bookings (session_id, business_id, user_id, paid_cents, fee_cents) values (s.id, b.id, me, k.price_cents, fee) returning * into r;
  insert into notifications (user_id, kind, title, link) values (me, 'booking', 'you''re in · ' || k.title || ' at ' || b.name, '/classes');
  return jsonb_build_object('id', r.id, 'code', r.code);
end $$;
grant execute on function public.book_class(uuid) to authenticated;

-- a full refund up to 24 hours before; none after (the studio is still paid for a no-show)
create or replace function public.cancel_class_booking(booking uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r biz_bookings; s biz_sessions; k biz_classes;
begin
  select * into r from biz_bookings where id = booking and user_id = auth.uid() for update;
  if r.id is null or r.status <> 'booked' then raise exception 'nothing to cancel'; end if;
  select * into s from biz_sessions where id = r.session_id;
  select * into k from biz_classes where id = s.class_id;
  if s.starts_at - interval '24 hours' <= now() then raise exception 'it''s inside 24 hours, so this one can''t be refunded'; end if;
  update biz_bookings set status = 'cancelled', cancelled_at = now() where id = r.id;
  insert into ledger_entries (user_id, amount_cents, kind, note) values (r.user_id, r.paid_cents, 'adjustment', 'refund · ' || k.title);
end $$;
grant execute on function public.cancel_class_booking(uuid) to authenticated;

create or replace function public.my_class_bookings() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'paid_cents', r.paid_cents, 'starts_at', s.starts_at, 'minutes', k.minutes,
    'title', k.title, 'business', b.name, 'business_id', b.id, 'address', b.address, 'cover_path', coalesce(k.cover_path, b.cover_path),
    'refundable', s.starts_at - interval '24 hours' > now()) order by s.starts_at), '[]'::jsonb)
  from biz_bookings r join biz_sessions s on s.id = r.session_id join biz_classes k on k.id = s.class_id join businesses b on b.id = r.business_id
  where r.user_id = auth.uid() and r.status <> 'cancelled' and s.starts_at > now() - interval '3 hours' $$;
grant execute on function public.my_class_bookings() to authenticated;

-- ---------- the business's own page (opened with its private key; no account) ----------
create or replace function public.biz_by_key(key text) returns uuid language sql stable security definer set search_path = public as $$
  select id from businesses where portal_key = key and char_length(key) >= 32 $$;
revoke execute on function public.biz_by_key(text) from public, anon, authenticated;

-- what a business is owed: every spot in a class that has started and wasn't cancelled, less rally's part, less what's been sent
create or replace function public.biz_owed(b uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'students', count(*) filter (where s.starts_at <= now()),
    'gross_cents', coalesce(sum(r.paid_cents) filter (where s.starts_at <= now()), 0),
    'fee_cents', coalesce(sum(r.fee_cents) filter (where s.starts_at <= now()), 0),
    'coming_cents', coalesce(sum(r.paid_cents - r.fee_cents) filter (where s.starts_at > now()), 0),
    'sent_cents', (select coalesce(sum(p.amount_cents), 0) from biz_payouts p where p.business_id = b),
    'owed_cents', coalesce(sum(r.paid_cents - r.fee_cents) filter (where s.starts_at <= now()), 0) - (select coalesce(sum(p.amount_cents), 0) from biz_payouts p where p.business_id = b))
  from biz_bookings r join biz_sessions s on s.id = r.session_id where r.business_id = b and r.status <> 'cancelled' $$;
revoke execute on function public.biz_owed(uuid) from public, anon, authenticated;

create or replace function public.biz_portal(key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b businesses;
begin
  select * into b from businesses where id = public.biz_by_key(key);
  if b.id is null then raise exception 'that link isn''t right · ask rally for a new one'; end if;
  return jsonb_build_object(
    'business', jsonb_build_object('id', b.id, 'name', b.name, 'kind', b.kind, 'about', b.about, 'address', b.address, 'cover_path', b.cover_path,
        'contact_email', b.contact_email, 'contact_phone', b.contact_phone, 'status', b.status, 'fee_pct', b.fee_pct, 'agreed_at', b.agreed_at,
        'school', (select short_name from schools where id = b.school_id)),
    'classes', (select coalesce(jsonb_agg(to_jsonb(k) - 'business_id' order by k.active desc, k.created_at), '[]'::jsonb) from biz_classes k where k.business_id = b.id),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'class_id', s.class_id, 'title', k.title, 'starts_at', s.starts_at, 'minutes', k.minutes, 'spots', s.spots, 'paused', s.paused,
          'price_cents', k.price_cents, 'closes_at', s.starts_at - make_interval(hours => k.release_hours),
          'roster', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', p.full_name, 'avatar_path', p.avatar_path, 'status', r.status) order by p.full_name), '[]'::jsonb)
                       from biz_bookings r join profiles p on p.id = r.user_id where r.session_id = s.id and r.status <> 'cancelled')) order by s.starts_at), '[]'::jsonb)
        from biz_sessions s join biz_classes k on k.id = s.class_id
       where s.business_id = b.id and s.starts_at > now() - interval '6 hours' and s.starts_at < now() + interval '15 days'),
    'money', public.biz_owed(b.id),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('amount_cents', p.amount_cents, 'sent_at', p.sent_at, 'note', p.note) order by p.sent_at desc), '[]'::jsonb) from biz_payouts p where p.business_id = b.id));
end $$;
grant execute on function public.biz_portal(text) to anon, authenticated;

create or replace function public.biz_portal_save(key text, patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid := public.biz_by_key(key);
begin
  if b is null then raise exception 'that link isn''t right'; end if;
  update businesses set
    about = case when patch ? 'about' then nullif(left(trim(patch->>'about'), 400), '') else about end,
    address = case when patch ? 'address' then nullif(left(trim(patch->>'address'), 120), '') else address end,
    cover_path = case when patch ? 'cover_path' then nullif(left(trim(patch->>'cover_path'), 300), '') else cover_path end,
    contact_email = case when patch ? 'contact_email' then nullif(left(trim(patch->>'contact_email'), 120), '') else contact_email end,
    contact_phone = case when patch ? 'contact_phone' then nullif(left(trim(patch->>'contact_phone'), 30), '') else contact_phone end,
    status = case when patch->>'status' in ('active', 'paused') then patch->>'status' else status end,
    agreed_at = case when (patch->>'agree')::boolean is true and agreed_at is null then now() else agreed_at end
  where id = b;
end $$;
grant execute on function public.biz_portal_save(text, jsonb) to anon, authenticated;

-- add or change a class. weekly (weekday + start_time) or a one-off night (at)
create or replace function public.biz_class_save(key text, k jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare b uuid := public.biz_by_key(key); cid uuid := nullif(k->>'id', '')::uuid; wd int := nullif(k->>'weekday', '')::int; st time := nullif(k->>'start_time', '')::time;
  one timestamptz := nullif(k->>'at', '')::timestamptz; normal int := (k->>'normal_cents')::int; price int := (k->>'price_cents')::int; sp int := coalesce((k->>'spots')::int, 5);
begin
  if b is null then raise exception 'that link isn''t right'; end if;
  if char_length(trim(coalesce(k->>'title', ''))) < 2 then raise exception 'give the class a name'; end if;
  if normal is null or price is null then raise exception 'add both prices'; end if;
  if price > normal then raise exception 'the student price can''t be more than your normal price'; end if;
  if wd is null and one is null and cid is null then raise exception 'pick a day and time'; end if;
  if cid is null then
    if (select count(*) from biz_classes where business_id = b and active) >= 30 then raise exception 'that''s a lot of classes · remove one first'; end if;
    insert into biz_classes (business_id, title, about, cover_path, weekday, start_time, minutes, normal_cents, price_cents, spots, release_hours, first_visit_only)
    values (b, trim(k->>'title'), nullif(trim(coalesce(k->>'about', '')), ''), nullif(k->>'cover_path', ''), wd, st, coalesce((k->>'minutes')::int, 60), normal, price, sp,
            coalesce((k->>'release_hours')::int, 12), coalesce((k->>'first_visit_only')::boolean, true)) returning id into cid;
  else
    update biz_classes set title = trim(k->>'title'), about = nullif(trim(coalesce(k->>'about', '')), ''), cover_path = coalesce(nullif(k->>'cover_path', ''), cover_path),
      weekday = wd, start_time = st, minutes = coalesce((k->>'minutes')::int, minutes), normal_cents = normal, price_cents = price, spots = sp,
      release_hours = coalesce((k->>'release_hours')::int, release_hours), first_visit_only = coalesce((k->>'first_visit_only')::boolean, first_visit_only),
      active = coalesce((k->>'active')::boolean, active)
    where id = cid and business_id = b;
    if not found then raise exception 'that class isn''t yours'; end if;
    -- dates nobody has booked follow the new day, time and spot count
    delete from biz_sessions s where s.class_id = cid and s.starts_at > now() and not exists (select 1 from biz_bookings r where r.session_id = s.id and r.status <> 'cancelled');
    update biz_sessions s set spots = greatest(sp, public.biz_taken(s.id)) where s.class_id = cid and s.starts_at > now();
  end if;
  if one is not null then
    if one < now() then raise exception 'that time has passed'; end if;
    insert into biz_sessions (class_id, business_id, starts_at, spots) values (cid, b, one, sp) on conflict do nothing;
  end if;
  perform public.biz_make_sessions(cid);
  return cid;
end $$;
grant execute on function public.biz_class_save(text, jsonb) to anon, authenticated;

-- take a class down. people already booked keep their dates
create or replace function public.biz_class_remove(key text, class uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid := public.biz_by_key(key);
begin
  if b is null then raise exception 'that link isn''t right'; end if;
  update biz_classes set active = false where id = class and business_id = b;
  delete from biz_sessions s where s.class_id = class and s.business_id = b and s.starts_at > now() and not exists (select 1 from biz_bookings r where r.session_id = s.id and r.status <> 'cancelled');
end $$;
grant execute on function public.biz_class_remove(text, uuid) to anon, authenticated;

-- one date: pause it (skip a week) or change how many student spots it has
create or replace function public.biz_session_set(key text, session uuid, spots int default null, paused boolean default null) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid := public.biz_by_key(key);
begin
  if b is null then raise exception 'that link isn''t right'; end if;
  if biz_session_set.paused is true and public.biz_taken(session) > 0 then raise exception 'students have already booked this one'; end if;
  update biz_sessions s set
    spots = case when biz_session_set.spots is null then s.spots else least(60, greatest(biz_session_set.spots, public.biz_taken(s.id))) end,
    paused = coalesce(biz_session_set.paused, s.paused)
  where s.id = session and s.business_id = b and s.starts_at > now();
  if not found then raise exception 'that date has passed'; end if;
end $$;
grant execute on function public.biz_session_set(text, uuid, int, boolean) to anon, authenticated;

-- at the door: by the code on the student's ticket, or by ticking their name
create or replace function public.biz_check_in(key text, code text default null, booking uuid default null, undo boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b uuid := public.biz_by_key(key); r biz_bookings; s biz_sessions;
begin
  if b is null then raise exception 'that link isn''t right'; end if;
  select * into r from biz_bookings where business_id = b and status <> 'cancelled'
    and ((booking is not null and id = booking) or (booking is null and biz_bookings.code = upper(regexp_replace(coalesce(biz_check_in.code, ''), '[^A-Za-z0-9]', '', 'g')))) for update;
  if r.id is null then raise exception 'no ticket with that code here'; end if;
  select * into s from biz_sessions where id = r.session_id;
  if s.starts_at > now() + interval '3 hours' then raise exception 'that ticket is for %', to_char(s.starts_at at time zone 'America/New_York', 'Dy Mon DD, HH12:MIam'); end if;
  update biz_bookings set status = case when undo then 'booked' else 'attended' end, checked_in_at = case when undo then null else now() end where id = r.id;
  return jsonb_build_object('name', (select full_name from profiles where id = r.user_id), 'title', (select title from biz_classes where id = s.class_id), 'starts_at', s.starts_at, 'already', r.status = 'attended' and not undo);
end $$;
grant execute on function public.biz_check_in(text, text, uuid, boolean) to anon, authenticated;

-- ---------- the rally team (mods only) ----------
create or replace function public.biz_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  return jsonb_build_object(
    'leads', (select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at desc), '[]'::jsonb) from business_leads l where l.created_at > now() - interval '120 days'),
    'businesses', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'kind', b.kind, 'status', b.status, 'fee_pct', b.fee_pct, 'portal_key', b.portal_key, 'agreed_at', b.agreed_at,
          'contact_email', b.contact_email, 'money', public.biz_owed(b.id),
          'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'title', k.title, 'promoted', k.promoted, 'active', k.active, 'price_cents', k.price_cents) order by k.created_at), '[]'::jsonb) from biz_classes k where k.business_id = b.id)) order by b.created_at desc), '[]'::jsonb)
        from businesses b where b.school_id = public.my_school()));
end $$;
grant execute on function public.biz_admin() to authenticated;

create or replace function public.biz_admin_save(b jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare bid uuid := nullif(b->>'id', '')::uuid; x businesses;
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  if bid is null then
    if char_length(trim(coalesce(b->>'name', ''))) < 2 then raise exception 'add the business''s name'; end if;
    insert into businesses (school_id, name, kind, about, address, contact_email, contact_phone, fee_pct, created_by)
    values (public.my_school(), trim(b->>'name'), coalesce(nullif(trim(coalesce(b->>'kind', '')), ''), 'class'), nullif(trim(coalesce(b->>'about', '')), ''), nullif(trim(coalesce(b->>'address', '')), ''),
            nullif(lower(trim(coalesce(b->>'contact_email', ''))), ''), nullif(trim(coalesce(b->>'contact_phone', '')), ''), coalesce((b->>'fee_pct')::int, 25), auth.uid()) returning * into x;
  else
    update businesses set name = coalesce(nullif(trim(coalesce(b->>'name', '')), ''), name), kind = coalesce(nullif(trim(coalesce(b->>'kind', '')), ''), kind),
      fee_pct = coalesce((b->>'fee_pct')::int, fee_pct), status = case when b->>'status' in ('active', 'paused') then b->>'status' else status end,
      portal_key = case when (b->>'new_key')::boolean is true then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') else portal_key end
    where id = bid and school_id = public.my_school() returning * into x;
    if x.id is null then raise exception 'that business isn''t at this school'; end if;
  end if;
  insert into admin_log (actor_id, role, tbl, op, row_id) values (auth.uid(), 'mod', 'businesses', case when bid is null then 'insert' else 'update' end, x.id::text);
  return jsonb_build_object('id', x.id, 'portal_key', x.portal_key);
end $$;
grant execute on function public.biz_admin_save(jsonb) to authenticated;

-- put a class at the front of the list with a "featured" tag, or take it back off
create or replace function public.biz_promote(class uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  update biz_classes k set promoted = on_ from businesses b where k.id = class and b.id = k.business_id and b.school_id = public.my_school();
end $$;
grant execute on function public.biz_promote(uuid, boolean) to authenticated;

-- money sent on to a business (by hand until Stripe pays them out)
create or replace function public.biz_payout_mark(b uuid, amount_cents int, note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  if not exists (select 1 from businesses x where x.id = b and x.school_id = public.my_school()) then raise exception 'that business isn''t at this school'; end if;
  if amount_cents <= 0 or amount_cents > ((public.biz_owed(b))->>'owed_cents')::int then raise exception 'that''s more than they''re owed'; end if;
  insert into biz_payouts (business_id, amount_cents, note, sent_by) values (b, amount_cents, nullif(trim(coalesce(note, '')), ''), auth.uid());
end $$;
grant execute on function public.biz_payout_mark(uuid, int, text) to authenticated;

create or replace function public.biz_lead_done(lead uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  update business_leads set handled_at = now() where id = lead;
end $$;
grant execute on function public.biz_lead_done(uuid) to authenticated;

-- ---------- the sample campus gets four studios ----------
do $$
declare s uuid; b uuid; k uuid;
begin
  select id into s from public.schools where name = 'Rally University' limit 1;
  if s is null then return; end if;
  if exists (select 1 from public.businesses where school_id = s) then return; end if;
  perform set_config('rally.bypass', 'on', true);

  insert into public.businesses (school_id, name, kind, about, address, cover_path, agreed_at) values
    (s, 'Riverside Pilates', 'pilates', 'reformer and mat classes in a bright room by the river. first-timers welcome.', '41 River St', 'https://rallyu.app/demo/ev/dance.jpg', now()) returning id into b;
  insert into public.biz_classes (business_id, title, about, weekday, start_time, minutes, normal_cents, price_cents, spots, promoted) values
    (b, 'beginner reformer', 'a slow first class on the machines. grip socks provided.', 2, '19:00', 50, 2500, 2000, 5, true),
    (b, 'mat flow', 'no equipment, all levels.', 4, '19:00', 45, 2200, 1800, 6, false);

  insert into public.businesses (school_id, name, kind, about, address, cover_path, agreed_at) values
    (s, 'Collar City Boxing', 'boxing', 'bag work and pad rounds. gloves to borrow at the desk.', '212 4th St', 'https://rallyu.app/demo/ev/nightrun.jpg', now()) returning id into b;
  insert into public.biz_classes (business_id, title, about, weekday, start_time, minutes, normal_cents, price_cents, spots) values
    (b, 'intro to boxing', 'stance, jab, cross. no sparring.', 3, '18:30', 60, 2500, 2000, 5);

  insert into public.businesses (school_id, name, kind, about, address, cover_path, agreed_at) values
    (s, 'The Test Kitchen', 'cooking', 'hands-on cooking nights. you eat what you make.', '8 Broadway', 'https://rallyu.app/demo/ev/pancakes.jpg', now()) returning id into b;
  insert into public.biz_classes (business_id, title, about, weekday, start_time, minutes, normal_cents, price_cents, spots, first_visit_only) values
    (b, 'fresh pasta night', 'dough from scratch and two sauces.', 4, '18:00', 120, 4000, 3200, 8, false);

  insert into public.businesses (school_id, name, kind, about, address, cover_path, agreed_at) values
    (s, 'Hudson Boulders', 'climbing', 'bouldering gym with a beginner wall. shoes included in a class.', '95 Hoosick St', 'https://rallyu.app/demo/ev/gear.jpg', now()) returning id into b;
  insert into public.biz_classes (business_id, title, about, weekday, start_time, minutes, normal_cents, price_cents, spots) values
    (b, 'learn to boulder', 'falling, footwork and your first routes.', 6, '11:00', 90, 3000, 2400, 6);

  perform public.biz_make_sessions();
end $$;
