-- Creator booking profiles (Dec 22). A DJ, photographer, videographer or tutor turns on "i take bookings", gets a
-- light profile (bio, a few media items, a price range, where they work) and a calendar they keep with one tap a date,
-- which replaces the availability graphic they redraw for their story. Booking stays a conversation: "request to
-- book" opens a normal chat with a card at the top, the creator replies like a DM, and "mark booked" turns the date
-- red. No payment. After the date, both sides are asked once for a short review.
-- Each creator has a public page at rallyu.app/@handle that works signed out.

create table if not exists public.creators (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  active boolean not null default true,
  kind text not null default 'dj' check (kind in ('dj', 'photographer', 'videographer', 'tutor', 'other')),
  handle text not null unique check (handle ~ '^[a-z0-9][a-z0-9._-]{2,23}$'),
  bio text check (char_length(bio) <= 200),
  price text check (char_length(price) <= 40),
  area text check (char_length(area) <= 60),
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 6),
  weekdays_open boolean not null default false,     -- false: weekdays show "message for weekday availability"
  updated_at timestamptz not null default now()
);
alter table public.creators enable row level security;

-- only the dates a creator has touched. untouched: a weekend is open, a weekday is hidden
create table if not exists public.creator_dates (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  state text not null check (state in ('open', 'booked', 'off')),
  primary key (user_id, day)
);
alter table public.creator_dates enable row level security;

create table if not exists public.creator_requests (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  day date,
  event_type text check (char_length(event_type) <= 60),
  location text check (char_length(location) <= 80),
  hours text check (char_length(hours) <= 40),
  budget text check (char_length(budget) <= 40),
  note text check (char_length(note) <= 500),
  thread_id uuid references public.threads(id) on delete set null,
  status text not null default 'requested' check (status in ('requested', 'booked')),
  created_at timestamptz not null default now(),
  booked_at timestamptz,
  prompted_at timestamptz
);
create index if not exists creator_requests_creator on public.creator_requests (creator_id);
create index if not exists creator_requests_requester on public.creator_requests (requester_id);
alter table public.creator_requests enable row level security;

create table if not exists public.creator_reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.creator_requests(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  about_id uuid not null references public.profiles(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  body text check (char_length(body) <= 300),
  created_at timestamptz not null default now(),
  unique (request_id, author_id)
);
create index if not exists creator_reviews_about on public.creator_reviews (about_id);
alter table public.creator_reviews enable row level security;

-- ---------- the creator's own settings ----------
create or replace function public.creator_mine() returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(c) from creators c where c.user_id = auth.uid() $$;
grant execute on function public.creator_mine() to authenticated;

create or replace function public.creator_save(patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h text := lower(trim(coalesce(patch->>'handle', ''))); cur creators; m jsonb := patch->'media';
begin
  if me is null then raise exception 'sign in first'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  select * into cur from creators where user_id = me;
  if cur.user_id is null or patch ? 'handle' then
    if h = '' and cur.user_id is null then
      -- a first handle from their name: "maya.rao", then "maya.rao2" if it's taken
      h := regexp_replace(lower((select full_name from profiles where id = me)), '[^a-z0-9]+', '.', 'g');
      h := left(trim(both '.' from h), 20);
      if char_length(h) < 3 then h := 'creator'; end if;
      while exists (select 1 from creators where handle = h) loop h := left(h, 20) || floor(random() * 90 + 10)::int; end loop;
    end if;
    if h !~ '^[a-z0-9][a-z0-9._-]{2,23}$' then raise exception 'a handle is 3 to 24 letters, numbers, dots or dashes'; end if;
    if h in ('rally', 'admin', 'support', 'help', 'review', 'book', 'creator', 'creators') and cur.user_id is null and patch ? 'handle' then raise exception 'that handle is taken'; end if;
    if exists (select 1 from creators where handle = h and user_id <> me) then raise exception 'that handle is taken'; end if;
  else h := cur.handle; end if;
  if m is not null and (jsonb_typeof(m) <> 'array' or jsonb_array_length(m) > 6) then raise exception 'six media items at most'; end if;
  insert into creators (user_id, active, kind, handle, bio, price, area, media, weekdays_open)
  values (me, coalesce((patch->>'active')::boolean, true), coalesce(nullif(patch->>'kind', ''), 'dj'), h, nullif(left(trim(coalesce(patch->>'bio', '')), 200), ''),
          nullif(left(trim(coalesce(patch->>'price', '')), 40), ''), nullif(left(trim(coalesce(patch->>'area', '')), 60), ''), coalesce(m, '[]'::jsonb), coalesce((patch->>'weekdays_open')::boolean, false))
  on conflict (user_id) do update set
    active = coalesce((patch->>'active')::boolean, creators.active),
    kind = coalesce(nullif(patch->>'kind', ''), creators.kind),
    handle = h,
    bio = case when patch ? 'bio' then nullif(left(trim(coalesce(patch->>'bio', '')), 200), '') else creators.bio end,
    price = case when patch ? 'price' then nullif(left(trim(coalesce(patch->>'price', '')), 40), '') else creators.price end,
    area = case when patch ? 'area' then nullif(left(trim(coalesce(patch->>'area', '')), 60), '') else creators.area end,
    media = coalesce(m, creators.media),
    weekdays_open = coalesce((patch->>'weekdays_open')::boolean, creators.weekdays_open),
    updated_at = now();
  return (select to_jsonb(c) from creators c where c.user_id = me);
end $$;
grant execute on function public.creator_save(jsonb) to authenticated;

-- what a date shows as, with nothing stored for it
create or replace function public.creator_day_default(d date, weekdays_open boolean) returns text language sql immutable as $$
  select case when extract(dow from d) in (0, 6) or weekdays_open then 'open' else 'off' end $$;

-- one tap a date: open → booked → (a weekday goes back to hidden) → open
create or replace function public.creator_set_date(day date) returns text
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare me uuid := auth.uid(); c creators; cur text; nxt text; def text;
begin
  select * into c from creators where user_id = me;
  if c.user_id is null then raise exception 'turn on bookings first'; end if;
  if day < current_date - 1 or day > current_date + 400 then raise exception 'pick a date in the next year'; end if;
  def := public.creator_day_default(day, c.weekdays_open);
  select state into cur from creator_dates where user_id = me and creator_dates.day = creator_set_date.day;
  cur := coalesce(cur, def);
  nxt := case cur when 'open' then 'booked' when 'booked' then case when def = 'off' then 'off' else 'open' end else 'open' end;
  if nxt = def then delete from creator_dates where user_id = me and creator_dates.day = creator_set_date.day;
  else insert into creator_dates (user_id, day, state) values (me, creator_set_date.day, nxt) on conflict (user_id, day) do update set state = excluded.state; end if;
  return nxt;
end $$;
grant execute on function public.creator_set_date(date) to authenticated;

-- ---------- the page anyone can open (signed in or not), by handle or by person ----------
create or replace function public.creator_page(handle text default null, u uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'school', (select short_name from schools where id = p.school_id),
    'kind', c.kind, 'handle', c.handle, 'bio', c.bio, 'price', c.price, 'area', c.area, 'media', c.media, 'weekdays_open', c.weekdays_open,
    'mine', p.id = auth.uid(), 'active', c.active,
    'days', (select coalesce(jsonb_object_agg(d.day, d.state), '{}'::jsonb) from creator_dates d where d.user_id = p.id and d.day >= current_date - 1 and d.day < current_date + 400),
    'stars', (select round(avg(r.stars)::numeric, 1) from creator_reviews r where r.about_id = p.id),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('stars', r.stars, 'body', r.body, 'by', split_part(a.full_name, ' ', 1), 'at', r.created_at) order by r.created_at desc), '[]'::jsonb)
                  from creator_reviews r join profiles a on a.id = r.author_id where r.about_id = p.id))
  from creators c join profiles p on p.id = c.user_id
  where p.deleted_at is null and (c.active or p.id = auth.uid())
    and ((creator_page.handle is not null and c.handle = lower(trim(leading '@' from creator_page.handle))) or (creator_page.u is not null and p.id = creator_page.u)) $$;
grant execute on function public.creator_page(text, uuid) to anon, authenticated;

-- "book someone": light cards, at your school
create or replace function public.creators_list(kind text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'handle', c.handle, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'kind', c.kind, 'price', c.price, 'area', c.area,
      'cover', (select m->>'path' from jsonb_array_elements(c.media) m where m->>'kind' = 'photo' limit 1),
      'stars', (select round(avg(r.stars)::numeric, 1) from creator_reviews r where r.about_id = p.id)) order by c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.active and p.deleted_at is null and p.school_id = public.my_school() and (creators_list.kind is null or c.kind = creators_list.kind)
    and not public.is_blocked_between(auth.uid(), p.id) $$;
grant execute on function public.creators_list(text) to authenticated;

-- ---------- request to book: a normal chat, with a card at the top ----------
create or replace function public.request_booking(creator uuid, day date default null, event_type text default null, location text default null, hours text default null, budget text default null, note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c creators; t uuid; r uuid; who text;
begin
  if me is null then raise exception 'sign in first'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  select * into c from creators where user_id = creator and active;
  if c.user_id is null then raise exception 'they aren''t taking bookings right now'; end if;
  if creator = me then raise exception 'that''s you'; end if;
  if public.is_blocked_between(me, creator) then raise exception 'they aren''t taking bookings right now'; end if;
  if (select count(*) from creator_requests q where q.requester_id = me and q.created_at > now() - interval '1 day') >= 10 then raise exception 'that''s a lot of requests for one day · try again tomorrow'; end if;
  if day is not null and day < current_date then raise exception 'that date has passed'; end if;
  if day is not null and coalesce((select state from creator_dates d where d.user_id = creator and d.day = request_booking.day), public.creator_day_default(day, c.weekdays_open)) = 'booked' then
    raise exception 'they''re already booked that day'; end if;
  t := public.start_dm(creator);
  insert into creator_requests (creator_id, requester_id, day, event_type, location, hours, budget, note, thread_id)
  values (creator, me, day, nullif(left(trim(coalesce(event_type, '')), 60), ''), nullif(left(trim(coalesce(location, '')), 80), ''), nullif(left(trim(coalesce(hours, '')), 40), ''),
          nullif(left(trim(coalesce(budget, '')), 40), ''), nullif(left(trim(coalesce(note, '')), 500), ''), t) returning id into r;
  select full_name into who from profiles where id = me;
  perform public.system_message(t, who || ' asked to book' || case when day is not null then ' ' || to_char(day, 'Dy, Mon FMDD') else '' end,
    jsonb_build_object('type', 'book_request', 'request_id', r, 'creator_id', creator, 'requester_id', me, 'day', day, 'event_type', nullif(trim(coalesce(event_type, '')), ''),
      'location', nullif(trim(coalesce(location, '')), ''), 'hours', nullif(trim(coalesce(hours, '')), ''), 'budget', nullif(trim(coalesce(budget, '')), ''), 'note', nullif(trim(coalesce(note, '')), '')));
  insert into notifications (user_id, kind, title, link) values (creator, 'booking', who || ' asked to book you' || case when day is not null then ' · ' || lower(to_char(day, 'Dy, Mon FMDD')) else '' end, '/chat/' || t);
  return t;
end $$;
grant execute on function public.request_booking(uuid, date, text, text, text, text, text) to authenticated;

create or replace function public.booking_request(id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', q.status, 'creator_id', q.creator_id, 'day', q.day) from creator_requests q
   where q.id = booking_request.id and auth.uid() in (q.creator_id, q.requester_id) $$;
grant execute on function public.booking_request(uuid) to authenticated;

-- the creator agrees: the date turns red on their calendar
create or replace function public.mark_booked(request uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q creator_requests;
begin
  select * into q from creator_requests where id = request and creator_id = auth.uid() for update;
  if q.id is null then raise exception 'that request isn''t yours'; end if;
  if q.status = 'booked' then return; end if;
  update creator_requests set status = 'booked', booked_at = now() where id = q.id;
  if q.day is not null then
    insert into creator_dates (user_id, day, state) values (q.creator_id, q.day, 'booked') on conflict (user_id, day) do update set state = 'booked';
  end if;
  if q.thread_id is not null then
    perform public.system_message(q.thread_id, 'booked' || case when q.day is not null then ' · ' || lower(to_char(q.day, 'Dy, Mon FMDD')) else '' end, jsonb_build_object('type', 'booked', 'request_id', q.id));
  end if;
  insert into notifications (user_id, kind, title, link) values (q.requester_id, 'booking', (select full_name from profiles where id = q.creator_id) || ' booked you in' || case when q.day is not null then ' · ' || lower(to_char(q.day, 'Dy, Mon FMDD')) else '' end, '/chat/' || q.thread_id);
end $$;
grant execute on function public.mark_booked(uuid) to authenticated;

-- ---------- reviews: one prompt each, the day after ----------
create or replace function public.creator_review_prompts() returns int
language plpgsql security definer set search_path = public as $$
declare q record; n int := 0;
begin
  for q in select r.*, pc.full_name cname, pr.full_name rname from creator_requests r join profiles pc on pc.id = r.creator_id join profiles pr on pr.id = r.requester_id
            where r.status = 'booked' and r.prompted_at is null and coalesce(r.day, (r.booked_at + interval '7 days')::date) < current_date loop
    insert into notifications (user_id, kind, title, link) values
      (q.requester_id, 'review', 'how was ' || split_part(q.cname, ' ', 1) || '? leave a short review', '/creator-review?r=' || q.id),
      (q.creator_id, 'review', 'how was working with ' || split_part(q.rname, ' ', 1) || '?', '/creator-review?r=' || q.id);
    update creator_requests set prompted_at = now() where id = q.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.creator_review_prompts() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-creator-reviews', '23 15 * * *', 'select public.creator_review_prompts()');
  end if;
end $$;

create or replace function public.creator_review_ctx(request uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('other', o.full_name, 'other_avatar', o.avatar_path, 'day', q.day, 'creator', q.creator_id = o.id,
    'done', exists (select 1 from creator_reviews r where r.request_id = q.id and r.author_id = auth.uid()),
    'ready', q.status = 'booked' and coalesce(q.day, q.booked_at::date) <= current_date)
  from creator_requests q join profiles o on o.id = case when q.creator_id = auth.uid() then q.requester_id else q.creator_id end
  where q.id = request and auth.uid() in (q.creator_id, q.requester_id) $$;
grant execute on function public.creator_review_ctx(uuid) to authenticated;

create or replace function public.leave_creator_review(request uuid, stars int, body text default null) returns void
language plpgsql security definer set search_path = public as $$
declare q creator_requests; me uuid := auth.uid();
begin
  select * into q from creator_requests where id = request and me in (creator_id, requester_id);
  if q.id is null then raise exception 'that booking isn''t yours'; end if;
  if q.status <> 'booked' or coalesce(q.day, q.booked_at::date) > current_date then raise exception 'you can review this after the date'; end if;
  if stars is null or stars < 1 or stars > 5 then raise exception 'pick one to five stars'; end if;
  insert into creator_reviews (request_id, author_id, about_id, stars, body)
  values (q.id, me, case when q.creator_id = me then q.requester_id else q.creator_id end, stars, nullif(left(trim(coalesce(body, '')), 300), ''))
  on conflict (request_id, author_id) do nothing;
  if not found then raise exception 'you already reviewed this one'; end if;
end $$;
grant execute on function public.leave_creator_review(uuid, int, text) to authenticated;

-- ---------- three sample creators, on the sample campus (real schools stay free of sample people) ----------
do $$
declare s uuid; ids uuid[]; dj uuid; ph uuid; tu uuid; base text := 'https://rallyu.app/demo/'; d date; sat date;
begin
  select id into s from public.schools where name = 'Rally University' limit 1;
  if s is null then return; end if;
  ids := array(select id from public.profiles where school_id = s and school_email like 'demo.%' and deleted_at is null
               and not exists (select 1 from public.creators c where c.user_id = profiles.id) order by created_at, id limit 3);
  if coalesce(array_length(ids, 1), 0) < 3 or exists (select 1 from public.creators c join public.profiles p on p.id = c.user_id where p.school_id = s) then return; end if;
  perform set_config('rally.bypass', 'on', true);
  dj := ids[1]; ph := ids[2]; tu := ids[3];
  insert into public.creators (user_id, kind, handle, bio, price, area, media) values
    (dj, 'dj', 'dj.' || regexp_replace(lower(split_part((select full_name from public.profiles where id = dj), ' ', 1)), '[^a-z0-9]', '', 'g'),
      'formals, house shows and club nights. open format: house, 2000s, latin.', '$150–300 / event', 'Albany + Troy',
      jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || 'concert.jpg'), jsonb_build_object('kind', 'photo', 'path', base || 'ev/mic2.jpg'),
                        jsonb_build_object('kind', 'photo', 'path', base || 'ev/dance2.jpg'), jsonb_build_object('kind', 'audio', 'path', 'https://soundcloud.com', 'label', 'spring formal set'))),
    (ph, 'photographer', regexp_replace(lower(split_part((select full_name from public.profiles where id = ph), ' ', 1)), '[^a-z0-9]', '', 'g') || '.photo',
      'grad photos, formals and club events. edits back in a week.', '$60–120 / hour', 'Troy + campus',
      jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || 'ev/photog.jpg'), jsonb_build_object('kind', 'photo', 'path', base || 'sunset.jpg'),
                        jsonb_build_object('kind', 'photo', 'path', base || 'peoples.jpg'), jsonb_build_object('kind', 'photo', 'path', base || 'leaves.jpg'))),
    (tu, 'tutor', regexp_replace(lower(split_part((select full_name from public.profiles where id = tu), ' ', 1)), '[^a-z0-9]', '', 'g') || '.tutors',
      'calc 1 and 2, physics 1, intro cs. i''ve been a TA for two years.', '$25–35 / hour', 'on campus or online',
      jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', base || 'ev/circuit.jpg'), jsonb_build_object('kind', 'photo', 'path', base || 'ev/coffee.jpg')));
  update public.creators set weekdays_open = true where user_id = tu;
  -- calendars that look lived in: a few weekends already booked, the tutor's sundays off
  sat := current_date + ((6 - extract(dow from current_date)::int + 7) % 7);
  insert into public.creator_dates (user_id, day, state) values
    (dj, sat, 'booked'), (dj, sat + 7, 'booked'), (dj, sat + 13, 'booked'), (dj, sat + 21, 'booked'), (dj, sat + 28, 'booked'), (dj, sat + 34, 'booked'), (dj, sat + 12, 'open'),
    (ph, sat + 1, 'booked'), (ph, sat + 7, 'booked'), (ph, sat + 14, 'booked'), (ph, sat + 20, 'booked'), (ph, sat + 4, 'open'), (ph, sat + 11, 'open')
  on conflict do nothing;
  for d in select generate_series(current_date, current_date + 60, interval '1 day')::date loop
    if extract(dow from d) = 0 then insert into public.creator_dates (user_id, day, state) values (tu, d, 'off') on conflict do nothing; end if;
    if extract(dow from d) in (2, 4) and (d - current_date) % 3 = 0 then insert into public.creator_dates (user_id, day, state) values (tu, d, 'booked') on conflict do nothing; end if;
  end loop;
  -- a couple of reviews, so the profile shows what one looks like
  insert into public.creator_requests (id, creator_id, requester_id, day, event_type, status, booked_at, prompted_at) values
    ('00000000-0000-4000-b000-000000000001', dj, ph, current_date - 20, 'spring formal', 'booked', now() - interval '40 days', now()),
    ('00000000-0000-4000-b000-000000000002', dj, tu, current_date - 48, 'house show', 'booked', now() - interval '60 days', now()),
    ('00000000-0000-4000-b000-000000000003', ph, dj, current_date - 12, 'club banquet', 'booked', now() - interval '30 days', now()),
    ('00000000-0000-4000-b000-000000000004', tu, ph, current_date - 6, 'calc 2 final', 'booked', now() - interval '14 days', now())
  on conflict do nothing;
  insert into public.creator_reviews (request_id, author_id, about_id, stars, body) values
    ('00000000-0000-4000-b000-000000000001', ph, dj, 5, 'read the room all night. the dance floor never emptied.'),
    ('00000000-0000-4000-b000-000000000002', tu, dj, 5, 'showed up early with her own speakers.'),
    ('00000000-0000-4000-b000-000000000003', dj, ph, 5, 'photos back in four days and everyone looked good.'),
    ('00000000-0000-4000-b000-000000000004', ph, tu, 4, 'explained series in a way that finally stuck.')
  on conflict do nothing;
end $$;
