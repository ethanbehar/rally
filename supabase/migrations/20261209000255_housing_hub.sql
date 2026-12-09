-- Housing as its own part of rally, built around the place (an address or building), the way people actually ask
-- ("is 2104 15th St okay?"), with landlords scored from what people say about the places they run.
--   housing_places: an address or building, its landlord, where it is
--   place_reviews:  set questions so reviews stay factual: overall, repairs, getting back to you, the deposit, value
--                   and quiet (1–5 each), would you rent again, rent paid per person, bedrooms, when you lived there,
--                   tags from a fixed list, a few words. One per person per place, editable.
-- Readers see "a student · lived there 2025–26", never a name: people can be honest about where they still live.
-- Only students at the same school read them. The old landlord-only star reviews still count toward a landlord.

create table if not exists public.housing_places (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default public.my_school() references public.schools (id),
  address     text not null check (char_length(address) between 3 and 120),
  name        text check (char_length(name) <= 60),
  area        text check (char_length(area) <= 60),
  kind        text not null default 'apartment' check (kind in ('apartment', 'house', 'building', 'dorm-style')),
  landlord_id uuid references public.landlords (id) on delete set null,
  lat         double precision,
  lng         double precision,
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index if not exists housing_places_address on public.housing_places (school_id, lower(address));
alter table public.housing_places enable row level security;
create policy housing_places_read on public.housing_places for select to authenticated using (school_id = public.my_school());

create table if not exists public.place_reviews (
  place_id    uuid not null references public.housing_places (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  overall     int not null check (overall between 1 and 5),
  repairs     int check (repairs between 1 and 5),
  responsive  int check (responsive between 1 and 5),
  deposit     int check (deposit between 1 and 5),
  value       int check (value between 1 and 5),
  quiet       int check (quiet between 1 and 5),
  would_again boolean,
  rent_cents  int check (rent_cents between 0 and 1000000),   -- per person, a month
  beds        int check (beds between 0 and 12),
  years       text check (char_length(years) <= 20),          -- "2025–26"
  tags        text[] not null default '{}',
  body        text check (char_length(body) <= 600),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (place_id, author_id)
);
alter table public.place_reviews enable row level security;   -- through the functions below only

create or replace function public.housing_tags() returns text[] language sql immutable as $$
  select array['fast repairs', 'slow repairs', 'got my deposit back', 'kept my deposit', 'easy to reach', 'hard to reach',
               'quiet', 'loud', 'close to campus', 'good value', 'pricey', 'pests', 'heat works', 'cold in winter',
               'parking', 'laundry inside', 'great landlord', 'would avoid']
$$;

-- one place's numbers
create or replace function public.place_stats(p uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'n', count(*), 'overall', round(avg(overall)::numeric, 1),
    'again', round(100.0 * count(*) filter (where would_again) / nullif(count(*) filter (where would_again is not null), 0)),
    'rent_lo', min(rent_cents), 'rent_hi', max(rent_cents),
    'repairs', round(avg(repairs)::numeric, 1), 'responsive', round(avg(responsive)::numeric, 1), 'deposit', round(avg(deposit)::numeric, 1),
    'value', round(avg(value)::numeric, 1), 'quiet', round(avg(quiet)::numeric, 1),
    'tags', coalesce((select jsonb_agg(t order by n desc) from (select t, count(*) n from place_reviews r2, unnest(r2.tags) t where r2.place_id = p group by 1 order by 2 desc limit 4) x), '[]'::jsonb))
  from place_reviews where place_id = p
$$;

-- one landlord's numbers: every review of every place they run, plus the older landlord-only stars
create or replace function public.landlord_stats(l uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with r as (select r.* from place_reviews r join housing_places hp on hp.id = r.place_id where hp.landlord_id = l),
       old as (select stars from landlord_reviews where landlord_id = l)
  select jsonb_build_object(
    'n', (select count(*) from r) + (select count(*) from old),
    'overall', round(((select coalesce(sum(overall), 0) from r) + (select coalesce(sum(stars), 0) from old))::numeric
                     / nullif((select count(*) from r) + (select count(*) from old), 0), 1),
    'again', (select round(100.0 * count(*) filter (where would_again) / nullif(count(*) filter (where would_again is not null), 0)) from r),
    'repairs', (select round(avg(repairs)::numeric, 1) from r), 'responsive', (select round(avg(responsive)::numeric, 1) from r),
    'deposit', (select round(avg(deposit)::numeric, 1) from r), 'value', (select round(avg(value)::numeric, 1) from r),
    'places', (select count(*) from housing_places where landlord_id = l),
    'tags', coalesce((select jsonb_agg(t order by n desc) from (select t, count(*) n from r, unnest(r.tags) t group by 1 order by 2 desc limit 4) x), '[]'::jsonb))
$$;

create or replace function public.housing_places_list(sort text default 'top', q text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by
           case when sort = 'cheap' then coalesce((x -> 'stats' ->> 'rent_lo')::int, 999999999) end,
           case when sort = 'reviewed' then (x -> 'stats' ->> 'n')::int end desc,
           case when sort = 'top' then coalesce((x -> 'stats' ->> 'overall')::numeric, 0) end desc,
           x ->> 'address'), '[]'::jsonb)
  from (
    select jsonb_build_object('id', hp.id, 'address', hp.address, 'name', hp.name, 'area', hp.area, 'kind', hp.kind, 'lat', hp.lat, 'lng', hp.lng,
             'landlord', case when l.id is not null then jsonb_build_object('id', l.id, 'name', l.name) end,
             'stats', public.place_stats(hp.id),
             'sublets', (select count(*) from listings li where li.kind = 'sublet' and li.status = 'active' and li.school_id = hp.school_id
                          and li.location_name is not null and lower(li.location_name) like '%' || lower(hp.address) || '%')) x
      from housing_places hp left join landlords l on l.id = hp.landlord_id
     where hp.school_id = public.my_school()
       and (q is null or trim(q) = '' or hp.address ilike '%' || q || '%' or hp.name ilike '%' || q || '%' or hp.area ilike '%' || q || '%' or l.name ilike '%' || q || '%')) y(x)
$$;

create or replace function public.housing_landlords_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by coalesce((x -> 'stats' ->> 'n')::int, 0) desc, x ->> 'name'), '[]'::jsonb) from (
    select jsonb_build_object('id', l.id, 'name', l.name, 'area', l.area, 'phone', l.phone, 'site', l.site, 'stats', public.landlord_stats(l.id)) x
      from landlords l where l.school_id = public.my_school()) y
$$;

-- what readers see of a review: never who wrote it
create or replace function public.review_json(r public.place_reviews) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('overall', r.overall, 'repairs', r.repairs, 'responsive', r.responsive, 'deposit', r.deposit, 'value', r.value, 'quiet', r.quiet,
    'would_again', r.would_again, 'rent_cents', r.rent_cents, 'beds', r.beds, 'years', r.years, 'tags', r.tags, 'body', r.body, 'at', r.updated_at,
    'mine', r.author_id = auth.uid(), 'year', (select class_year from profiles where id = r.author_id), 'verified', (select verified from profiles where id = r.author_id))
$$;

create or replace function public.housing_place(p uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', hp.id, 'address', hp.address, 'name', hp.name, 'area', hp.area, 'kind', hp.kind, 'lat', hp.lat, 'lng', hp.lng,
    'landlord', case when l.id is not null then jsonb_build_object('id', l.id, 'name', l.name, 'phone', l.phone, 'site', l.site, 'stats', public.landlord_stats(l.id)) end,
    'stats', public.place_stats(hp.id),
    'reviews', coalesce((select jsonb_agg(public.review_json(r) order by r.updated_at desc) from place_reviews r where r.place_id = hp.id
                          and not public.is_blocked_between(auth.uid(), r.author_id)), '[]'::jsonb),
    'sublets', coalesce((select jsonb_agg(jsonb_build_object('id', li.id, 'title', li.title, 'price_cents', li.price_cents)) from listings li
                          where li.kind = 'sublet' and li.status = 'active' and li.school_id = hp.school_id and li.location_name is not null
                            and lower(li.location_name) like '%' || lower(hp.address) || '%'), '[]'::jsonb))
  from housing_places hp left join landlords l on l.id = hp.landlord_id
  where hp.id = p and hp.school_id = public.my_school()
$$;

create or replace function public.housing_landlord(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', ll.id, 'name', ll.name, 'area', ll.area, 'phone', ll.phone, 'site', ll.site, 'stats', public.landlord_stats(ll.id),
    'places', coalesce((select jsonb_agg(jsonb_build_object('id', hp.id, 'address', hp.address, 'name', hp.name, 'area', hp.area, 'stats', public.place_stats(hp.id)) order by hp.address)
                         from housing_places hp where hp.landlord_id = ll.id), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(public.review_json(r) || jsonb_build_object('place', hp.address) order by r.updated_at desc)
                          from place_reviews r join housing_places hp on hp.id = r.place_id where hp.landlord_id = ll.id
                           and not public.is_blocked_between(auth.uid(), r.author_id)), '[]'::jsonb),
    'older', coalesce((select jsonb_agg(jsonb_build_object('stars', o.stars, 'body', o.body, 'at', o.created_at) order by o.created_at desc)
                        from landlord_reviews o where o.landlord_id = ll.id and o.body is not null), '[]'::jsonb))
  from landlords ll where ll.id = l and ll.school_id = public.my_school()
$$;

create or replace function public.housing_add_place(address_ text, name_ text default null, area_ text default null, kind_ text default 'apartment',
                                                    landlord_ uuid default null, landlord_name text default null, lat_ double precision default null, lng_ double precision default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare id_ uuid; ll uuid := landlord_;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from housing_places where created_by = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'that''s a lot for one day. try again tomorrow'; end if;
  select id into id_ from housing_places where school_id = public.my_school() and lower(address) = lower(trim(address_));
  if id_ is not null then return id_; end if;   -- already here: open that one
  if ll is null and nullif(trim(landlord_name), '') is not null then
    select id into ll from landlords where school_id = public.my_school() and lower(name) = lower(trim(landlord_name));
    if ll is null then insert into landlords (name) values (trim(landlord_name)) returning id into ll; end if;
  end if;
  insert into housing_places (address, name, area, kind, landlord_id, lat, lng)
  values (trim(address_), nullif(trim(name_), ''), nullif(trim(area_), ''), coalesce(kind_, 'apartment'), ll, lat_, lng_) returning id into id_;
  return id_;
end $$;

create or replace function public.housing_review(p uuid, overall_ int, repairs_ int default null, responsive_ int default null, deposit_ int default null,
                                                 value_ int default null, quiet_ int default null, would_again_ boolean default null, rent_cents_ int default null,
                                                 beds_ int default null, years_ text default null, tags_ text[] default '{}', body_ text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if not exists (select 1 from housing_places where id = p and school_id = public.my_school()) then raise exception 'place not found'; end if;
  insert into place_reviews (place_id, author_id, overall, repairs, responsive, deposit, value, quiet, would_again, rent_cents, beds, years, tags, body)
  values (p, auth.uid(), overall_, repairs_, responsive_, deposit_, value_, quiet_, would_again_, rent_cents_, beds_, nullif(trim(years_), ''),
          coalesce((select array_agg(t) from unnest(tags_) t where t = any (public.housing_tags())), '{}'), nullif(trim(body_), ''))
  on conflict (place_id, author_id) do update set overall = excluded.overall, repairs = excluded.repairs, responsive = excluded.responsive,
    deposit = excluded.deposit, value = excluded.value, quiet = excluded.quiet, would_again = excluded.would_again, rent_cents = excluded.rent_cents,
    beds = excluded.beds, years = excluded.years, tags = excluded.tags, body = excluded.body, updated_at = now();
end $$;

create or replace function public.housing_review_delete(p uuid, author uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if author is not null and author <> auth.uid() and not public.is_admin() then raise exception 'not yours'; end if;
  delete from place_reviews where place_id = p and author_id = coalesce(author, auth.uid());
end $$;

revoke all on function public.housing_places_list(text, text), public.housing_landlords_list(), public.housing_place(uuid), public.housing_landlord(uuid),
  public.housing_add_place(text, text, text, text, uuid, text, double precision, double precision),
  public.housing_review(uuid, int, int, int, int, int, int, boolean, int, int, text, text[], text), public.housing_review_delete(uuid, uuid) from anon, public;
grant execute on function public.housing_places_list(text, text), public.housing_landlords_list(), public.housing_place(uuid), public.housing_landlord(uuid),
  public.housing_add_place(text, text, text, text, uuid, text, double precision, double precision),
  public.housing_review(uuid, int, int, int, int, int, int, boolean, int, int, text, text[], text), public.housing_review_delete(uuid, uuid), public.housing_tags() to authenticated;
revoke all on function public.place_stats(uuid), public.landlord_stats(uuid), public.review_json(public.place_reviews) from anon, public;

-- sample places, landlords and reviews on the hidden sample campus
do $$
declare demo uuid; ppl uuid[]; n int; l uuid[] := '{}'; ll uuid; p uuid; i int; j int; who int := 0;
  lords text[][] := array[['Collar City Properties', 'downtown'], ['Hilltop Rentals', 'the hill'], ['Sage Ave Housing', 'sage ave'], ['Burdett Group', 'burdett'], ['Ferry St Lofts LLC', 'downtown']];
  homes text[][] := array[
    ['2104 15th St', null, 'the hill', 'house', '2'], ['18 Sage Ave', 'Sage Commons', 'sage ave', 'building', '3'], ['450 Congress St', null, 'downtown', 'apartment', '1'],
    ['77 Burdett Ave', 'The Burdett', 'burdett', 'building', '4'], ['9 Ferry St', 'Ferry St Lofts', 'downtown', 'building', '5'], ['312 Pawling Ave', null, 'the hill', 'house', '2'],
    ['1600 Tibbits Ave', null, 'the hill', 'house', '1'], ['25 College Ave', 'College Ave Flats', 'sage ave', 'apartment', '3']];
  bodies text[] := array[
    'landlord fixed the heat the same day. walls are thin though.', 'great spot, 6 min to class. got the whole deposit back.',
    'mice in the fall, they sent someone but it took two weeks.', 'honestly the best value near campus. laundry in the basement.',
    'they kept $400 of my deposit for "cleaning". take photos when you move in.', 'super quiet street, parking out front.',
    'heat barely works in january. bring a space heater.', 'really responsive, texted back within the hour every time.',
    'nice place but overpriced for what it is.', 'would live here again in a heartbeat.', null, null];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  if exists (select 1 from public.housing_places where school_id = demo) then return; end if;
  perform set_config('rally.bypass', 'on', true);
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%' and school_email not like 'demo.crowd%' and school_id = demo and deleted_at is null;
  n := coalesce(cardinality(ppl), 0);
  if n < 8 then return; end if;
  for i in 1 .. array_length(lords, 1) loop
    select id into ll from public.landlords where school_id = demo and lower(name) = lower(lords[i][1]);
    if ll is null then insert into public.landlords (school_id, name, area, created_by) values (demo, lords[i][1], lords[i][2], ppl[1]) returning id into ll; end if;
    l := l || ll;
  end loop;
  for i in 1 .. array_length(homes, 1) loop
    insert into public.housing_places (school_id, address, name, area, kind, landlord_id, lat, lng, created_by)
    values (demo, homes[i][1], homes[i][2], homes[i][3], homes[i][4], l[homes[i][5]::int], 42.7302 + (i - 4) * 0.004, -73.6788 + ((i * 37) % 9 - 4) * 0.004, ppl[1 + i % n])
    returning id into p;
    -- a spread: the hill houses do well, the Burdett does badly, the rest in between
    for j in 1 .. 3 + (i * 5) % 6 loop
      who := who + 1;
      insert into public.place_reviews (place_id, author_id, overall, repairs, responsive, deposit, value, quiet, would_again, rent_cents, beds, years, tags, body, created_at, updated_at)
      values (p, ppl[1 + (who * 7) % n],
        greatest(1, least(5, (case when homes[i][5] = '4' then 2 when homes[i][4] = 'house' then 4 else 3 end) + (j % 3) - 1)),
        greatest(1, least(5, 3 + ((i + j) % 3) - 1 - case when homes[i][5] = '4' then 1 else 0 end)),
        greatest(1, least(5, 4 - ((i * j) % 3) + case when homes[i][4] = 'house' then 1 else 0 end)),
        greatest(1, least(5, 3 + (j % 2) - case when homes[i][5] = '4' then 2 else 0 end)),
        greatest(1, least(5, 3 + ((i + 2 * j) % 3) - 1)),
        greatest(1, least(5, 3 + (i % 3) - (j % 2))),
        not (homes[i][5] = '4' and j % 3 <> 0) and j % 5 <> 4,
        (55000 + ((i * 7 + j * 3) % 9) * 5000) + case when homes[i][4] = 'building' then 15000 else 0 end,
        2 + (i + j) % 3, (array['2023–24', '2024–25', '2025–26'])[1 + (i + j) % 3],
        string_to_array((array['fast repairs,close to campus', 'got my deposit back,quiet', 'slow repairs,pests', 'good value,laundry inside',
               'kept my deposit,pricey', 'quiet,parking', 'cold in winter,slow repairs', 'easy to reach,great landlord'])[1 + (i + j) % 8], ','),
        bodies[1 + (i * 3 + j) % cardinality(bodies)], now() - make_interval(days => (i * 11 + j * 23) % 300), now() - make_interval(days => (i * 11 + j * 23) % 300))
      on conflict do nothing;
    end loop;
  end loop;
end $$;
