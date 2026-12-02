-- Places around town with a one-tap thumbs up, and "recs" on a profile: a few small squares for a song, a place,
-- an order, something to watch, a class, or anything else. A place rec also counts as a thumbs up for that place.

create table public.places (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 60),
  category   text not null default 'food' check (category in ('food', 'coffee', 'outdoors', 'shops', 'night', 'other')),
  area       text check (char_length(area) <= 40),      -- "downtown", "Hoosick st", "20 min drive"
  blurb      text check (char_length(blurb) <= 120),
  lat        double precision,
  lng        double precision,
  added_by   uuid references public.profiles (id) on delete set null,
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index places_name on public.places (school_id, lower(name));
create table public.place_likes (
  place_id   uuid not null references public.places (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id)
);
create index on public.place_likes (user_id);
alter table public.places enable row level security;
alter table public.place_likes enable row level security;
create policy places_read on public.places for select to authenticated using (school_id = public.my_school() and not hidden);
create policy places_admin on public.places for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy place_likes_read on public.place_likes for select to authenticated using (true);
create policy place_likes_mine on public.place_likes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- a student adds a place that isn't listed yet (or gets the one already there with that name)
create or replace function public.add_place(n text, cat text default 'food') returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; s uuid := public.my_school(); nm text := btrim(n);
begin
  if s is null then raise exception 'sign in first'; end if;
  if char_length(nm) < 2 or char_length(nm) > 60 then raise exception 'give the place a name'; end if;
  select id into pid from public.places where school_id = s and lower(name) = lower(nm);
  if pid is not null then return pid; end if;
  if (select count(*) from public.places where added_by = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'that''s a lot of new places for one day. try again tomorrow';
  end if;
  insert into public.places (school_id, name, category, added_by)
    values (s, nm, case when cat in ('food', 'coffee', 'outdoors', 'shops', 'night', 'other') then cat else 'other' end, auth.uid())
    returning id into pid;
  return pid;
end $$;

create or replace function public.like_place(p uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.places where id = p and school_id = public.my_school()) then raise exception 'not found'; end if;
  if on_ then insert into public.place_likes (place_id, user_id) values (p, auth.uid()) on conflict do nothing;
  else delete from public.place_likes where place_id = p and user_id = auth.uid();
  end if;
end $$;

create table public.profile_recs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('song', 'place', 'order', 'watch', 'class', 'thing')),
  title      text not null check (char_length(title) between 1 and 60),
  sub        text check (char_length(sub) <= 60),
  place_id   uuid references public.places (id) on delete set null,
  url        text check (char_length(url) <= 300),
  image_url  text check (char_length(image_url) <= 300),
  position   int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.profile_recs (user_id, position);
create index on public.profile_recs (place_id) where place_id is not null;
alter table public.profile_recs enable row level security;
create policy recs_read on public.profile_recs for select to authenticated
  using (user_id = auth.uid() or (not public.is_blocked_between(auth.uid(), user_id)
         and exists (select 1 from public.profiles p where p.id = user_id and p.school_id = public.my_school())));
create policy recs_delete on public.profile_recs for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- add or change one of my recs. six at most, links only to http(s).
create or replace function public.set_rec(k text, t text, s text default null, p uuid default null, u text default null, img text default null, rec uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid := rec; me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if btrim(coalesce(t, '')) = '' then raise exception 'what are you recommending?'; end if;
  if u is not null and u !~* '^https://' then u := null; end if;
  if img is not null and img !~* '^https://' then img := null; end if;
  if p is not null and not exists (select 1 from public.places where id = p and school_id = public.my_school()) then p := null; end if;
  if rid is not null then
    update public.profile_recs set kind = k, title = btrim(t), sub = nullif(btrim(coalesce(s, '')), ''), place_id = p, url = u, image_url = img
     where id = rid and user_id = me;
    if not found then raise exception 'not found'; end if;
  else
    if (select count(*) from public.profile_recs where user_id = me) >= 6 then raise exception 'six recs is the limit. swap one out'; end if;
    insert into public.profile_recs (user_id, kind, title, sub, place_id, url, image_url, position)
      values (me, k, btrim(t), nullif(btrim(coalesce(s, '')), ''), p, u, img, coalesce((select max(position) + 1 from public.profile_recs where user_id = me), 0))
      returning id into rid;
  end if;
  if p is not null then insert into public.place_likes (place_id, user_id) values (p, me) on conflict do nothing; end if;
  return rid;
end $$;

-- every place for my school with its thumbs up, whether I gave one, how many profiles carry it, and which friends like it
create or replace function public.town_places() returns table (
  id uuid, name text, category text, area text, blurb text, lat double precision, lng double precision,
  likes int, liked boolean, recs int, friends text[], friend_count int)
language sql stable security definer set search_path = public as $$
  with fr as (
    select case when requester_id = auth.uid() then addressee_id else requester_id end as id
      from public.friendships where status = 'accepted' and auth.uid() in (requester_id, addressee_id)
  )
  select pl.id, pl.name, pl.category, pl.area, pl.blurb, pl.lat, pl.lng,
    (select count(*)::int from public.place_likes l where l.place_id = pl.id),
    exists (select 1 from public.place_likes l where l.place_id = pl.id and l.user_id = auth.uid()),
    (select count(*)::int from public.profile_recs r where r.place_id = pl.id),
    coalesce((select array_agg(x.n) from (select split_part(p.full_name, ' ', 1) as n from public.place_likes l join fr on fr.id = l.user_id join public.profiles p on p.id = l.user_id where l.place_id = pl.id order by l.created_at desc limit 3) x), '{}'),
    (select count(*)::int from public.place_likes l join fr on fr.id = l.user_id where l.place_id = pl.id)
  from public.places pl
  where pl.school_id = public.my_school() and not pl.hidden
$$;

grant execute on function public.add_place(text, text), public.like_place(uuid, boolean), public.set_rec(text, text, text, uuid, text, text, uuid), public.town_places() to authenticated;

-- ---------- the places around RPI ----------
-- a starting list. students add the rest; anything closed or wrong gets hidden from the mod page.
insert into public.places (school_id, name, category, area, blurb)
select s.id, v.name, v.category, v.area, v.blurb
from public.schools s, (values
  ('Dinosaur Bar-B-Que', 'food', 'on the river', 'barbecue with a deck over the Hudson'),
  ('Famous Lunch', 'food', 'downtown', 'tiny hot dogs with zippy sauce since 1932'),
  ('Muddaddy Flats', 'food', 'downtown', 'stuffed quesadillas'),
  ('La Capital Tacos', 'food', 'downtown', 'Mexico City style tacos'),
  ('DeFazio''s Pizzeria', 'food', 'Little Italy', 'wood-fired pizza'),
  ('Nighthawks', 'food', 'downtown', null),
  ('The Seasoning House', 'food', 'downtown', null),
  ('Sunhee''s Farm and Kitchen', 'food', 'downtown', 'Korean home cooking'),
  ('K-Plate', 'food', 'downtown', 'Korean barbecue'),
  ('Oh Corn! Arepas', 'food', 'downtown', 'arepas and empanadas'),
  ('Shalimar', 'food', 'downtown', 'Indian and Pakistani'),
  ('Kuma Ani', 'food', 'downtown', null),
  ('Tara Kitchen', 'food', 'downtown', 'Moroccan'),
  ('Naughters', 'food', 'downtown', null),
  ('Manory''s', 'food', 'downtown', 'diner breakfast all day'),
  ('Little Pecks', 'food', 'downtown', 'all-day cafe'),
  ('Whisky Pickle', 'food', 'downtown', 'burgers'),
  ('Ali Baba', 'food', '15th st', 'Turkish, bread from the wood oven'),
  ('I Love NY Pizza', 'food', 'downtown', 'late slices'),
  ('Slidin'' Dirty', 'food', 'downtown', 'sliders'),
  ('Unagi Sushi', 'food', 'downtown', null),
  ('The Placid Baker', 'food', 'downtown', 'bread and pastries'),
  ('Thunder Mountain Curry', 'food', 'on campus', 'the curry cart'),
  ('Jacob Alejandro', 'coffee', 'downtown', null),
  ('Alias Coffee', 'coffee', 'downtown', null),
  ('Mojos Cafe and Gallery', 'coffee', 'downtown', null),
  ('Café Euphoria', 'coffee', 'downtown', null),
  ('The Whistling Kettle', 'coffee', 'downtown', 'a wall of teas'),
  ('Yes Folk Tonics', 'coffee', 'downtown', 'kombucha and tea'),
  ('Collar City Cold Pressed', 'coffee', 'downtown', 'juice bar'),
  ('Prospect Park', 'outdoors', '10 min walk', 'the view over the city'),
  ('Poestenkill Gorge', 'outdoors', 'south Troy', 'waterfall and a short trail'),
  ('Burden Pond', 'outdoors', 'south Troy', null),
  ('Riverfront Park', 'outdoors', 'downtown', null),
  ('Frear Park', 'outdoors', 'north of campus', 'golf, and skating in winter'),
  ('Oakwood Cemetery', 'outdoors', 'Lansingburgh', 'the overlook'),
  ('Peebles Island State Park', 'outdoors', '10 min drive', 'flat trails around the island'),
  ('Grafton Lakes State Park', 'outdoors', '25 min drive', 'swimming and hiking'),
  ('Thacher State Park', 'outdoors', '40 min drive', 'the Indian Ladder trail'),
  ('Jiminy Peak', 'outdoors', '50 min drive', 'the closest real skiing'),
  ('Troy Waterfront Farmers Market', 'shops', 'downtown', 'Saturdays'),
  ('Market 32', 'shops', 'Hoosick st', 'groceries'),
  ('Aldi', 'shops', 'Hoosick st', 'cheap groceries'),
  ('Walmart', 'shops', 'Brunswick', null),
  ('Stewart''s Shops', 'shops', 'everywhere', 'ice cream, coffee, gas'),
  ('Market Block Books', 'shops', 'downtown', 'bookstore'),
  ('River Street Beat Shop', 'shops', 'downtown', 'records'),
  ('Crossgates Mall', 'shops', '20 min drive', null),
  ('Brown''s Brewing', 'night', 'on the river', 'brewpub'),
  ('Rare Form Brewing', 'night', 'downtown', null),
  ('Wolff''s Biergarten', 'night', 'downtown', 'soccer on the screens'),
  ('The Ruck', 'night', 'downtown', 'wings'),
  ('Footsy Magoos', 'night', 'downtown', null),
  ('Lucas Confectionery', 'night', 'downtown', 'wine bar'),
  ('Franklin Alley Social Club', 'night', 'downtown', 'shuffleboard'),
  ('Troy Savings Bank Music Hall', 'night', 'downtown', 'concerts'),
  ('No Fun', 'night', 'downtown', 'small shows'),
  ('Proctors', 'night', 'Schenectady', 'touring shows'),
  ('Troy Night Out', 'other', 'downtown', 'last Friday of the month'),
  ('Troy Victorian Stroll', 'other', 'downtown', 'early December'),
  ('Albany-Rensselaer station', 'other', '15 min drive', 'Amtrak to NYC and Boston'),
  ('Albany airport', 'other', '20 min drive', null)
) as v(name, category, area, blurb)
where 'rpi.edu' = any (s.email_domains)
on conflict do nothing;

-- sample thumbs up and recs on the demo students, so the page isn't empty on day one
do $$
declare d record; i int := 0; pl uuid;
begin
  for d in select p.id, p.school_id from public.profiles p where p.school_email like 'demo.%@rpi.edu' order by p.school_email loop
    i := i + 1;
    insert into public.place_likes (place_id, user_id)
      select x.id, d.id from (select id, row_number() over (order by name) as rn from public.places where school_id = d.school_id) x
       where (x.rn * 7 + i * 3) % 5 < 2 on conflict do nothing;
    if i % 2 = 1 then
      select id into pl from public.places where school_id = d.school_id and name = (array['Muddaddy Flats', 'Famous Lunch', 'Jacob Alejandro', 'Prospect Park', 'Ali Baba', 'Dinosaur Bar-B-Que'])[1 + (i / 2) % 6];
      if pl is not null and not exists (select 1 from public.profile_recs where user_id = d.id) then
        insert into public.profile_recs (user_id, kind, title, sub, place_id, position)
          select d.id, 'place', name, area, id, 0 from public.places where id = pl;
        insert into public.profile_recs (user_id, kind, title, sub, position) values
          (d.id, 'class', (array['Intro to Cognitive Science', 'Data Structures', 'Minds and Machines', 'Art, Community and Technology', 'Astronomy', 'Deep Listening'])[1 + (i / 2) % 6], 'take it', 1);
      end if;
    end if;
  end loop;
end $$;
