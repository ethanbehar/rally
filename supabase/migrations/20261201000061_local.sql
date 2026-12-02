-- The local side of Rally: places get a kind, tags, a picture and things people do there (voted up), a check-in
-- ("i went") is a visit tied to a place, and the lists come back in one call.

alter table public.places add column kind_label text check (char_length(kind_label) <= 30);
alter table public.places add column tags text[] not null default '{}';
alter table public.places add column image_path text;
alter table public.places add column when_text text check (char_length(when_text) <= 40);   -- "every sat · 9 am" for the regulars

create table public.place_acts (
  id         uuid primary key default gen_random_uuid(),
  place_id   uuid not null references public.places (id) on delete cascade,
  label      text not null check (char_length(label) between 2 and 24),
  sample_up  int not null default 0,     -- starter counts on the demo list; real votes add to it
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index place_acts_label on public.place_acts (place_id, lower(label));
create table public.place_act_votes (
  act_id  uuid not null references public.place_acts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  primary key (act_id, user_id)
);
alter table public.place_acts enable row level security;
alter table public.place_act_votes enable row level security;
create policy place_acts_read on public.place_acts for select to authenticated using (true);
create policy place_act_votes_read on public.place_act_votes for select to authenticated using (true);
create policy place_act_votes_mine on public.place_act_votes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.visits add column place_id uuid references public.places (id) on delete set null;
alter table public.visits add column activity text check (char_length(activity) <= 24);
alter table public.visits add column verified boolean not null default false;

create or replace function public.vote_act(a uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.place_acts x join public.places p on p.id = x.place_id where x.id = a and p.school_id = public.my_school()) then raise exception 'not found'; end if;
  if on_ then insert into public.place_act_votes (act_id, user_id) values (a, auth.uid()) on conflict do nothing;
  else delete from public.place_act_votes where act_id = a and user_id = auth.uid(); end if;
end $$;

create or replace function public.add_act(p uuid, l text) returns uuid
language plpgsql security definer set search_path = public as $$
declare aid uuid; lb text := lower(btrim(l));
begin
  if not exists (select 1 from public.places where id = p and school_id = public.my_school()) then raise exception 'not found'; end if;
  if char_length(lb) < 2 or char_length(lb) > 24 then raise exception 'keep it to a few words'; end if;
  select id into aid from public.place_acts where place_id = p and lower(label) = lb;
  if aid is null then
    if (select count(*) from public.place_acts where place_id = p) >= 8 then raise exception 'that place has plenty of ideas already. vote one up'; end if;
    insert into public.place_acts (place_id, label, created_by) values (p, lb, auth.uid()) returning id into aid;
  end if;
  insert into public.place_act_votes (act_id, user_id) values (aid, auth.uid()) on conflict do nothing;
  return aid;
end $$;

-- "i went": a visit tied to the place. with a location close to the place's own, it counts as verified.
create or replace function public.place_check_in(p uuid, act text default null, img text default null, cap text default null, la double precision default null, ln double precision default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pl public.places; vid uuid; ok boolean := false; cat text;
begin
  select * into pl from public.places where id = p and school_id = public.my_school();
  if not found then raise exception 'not found'; end if;
  if (select count(*) from public.visits where author_id = auth.uid() and created_at > now() - interval '1 day') >= 12 then raise exception 'that''s a lot of check-ins for one day'; end if;
  if la is not null and ln is not null and pl.lat is not null and pl.lng is not null then
    ok := sqrt(power((la - pl.lat) * 111000, 2) + power((ln - pl.lng) * 82000, 2)) < 600;
  end if;
  cat := case when pl.category in ('food', 'coffee', 'outdoors', 'shops', 'night', 'other') then pl.category else 'other' end;
  insert into public.visits (place, category, caption, image_path, place_id, activity, verified)
    values (pl.name, cat, nullif(left(btrim(coalesce(cap, '')), 200), ''), img, p, nullif(lower(left(btrim(coalesce(act, '')), 24)), ''), ok)
    returning id into vid;
  if nullif(btrim(coalesce(act, '')), '') is not null then
    begin perform public.add_act(p, act); exception when others then null; end;
  end if;
  return vid;
end $$;

-- everything for the local page in one call
create or replace function public.local_places() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pl.id, 'name', pl.name, 'category', pl.category, 'area', pl.area, 'blurb', pl.blurb, 'kind', pl.kind_label, 'tags', pl.tags,
    'image_path', pl.image_path, 'when_text', pl.when_text, 'lat', pl.lat, 'lng', pl.lng,
    'likes', (select count(*) from public.place_likes l where l.place_id = pl.id),
    'liked', exists (select 1 from public.place_likes l where l.place_id = pl.id and l.user_id = auth.uid()),
    'went', (select count(*) from public.visits v where v.place_id = pl.id),
    'acts', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label,
                'up', a.sample_up + (select count(*) from public.place_act_votes v where v.act_id = a.id),
                'mine', exists (select 1 from public.place_act_votes v where v.act_id = a.id and v.user_id = auth.uid()))
              order by a.sample_up + (select count(*) from public.place_act_votes v where v.act_id = a.id) desc)
            from public.place_acts a where a.place_id = pl.id), '[]'::jsonb)
  ) order by pl.name), '[]'::jsonb)
  from public.places pl where pl.school_id = public.my_school() and not pl.hidden
$$;

grant execute on function public.vote_act(uuid, boolean), public.add_act(uuid, text), public.place_check_in(uuid, text, text, text, double precision, double precision), public.local_places() to authenticated;

-- ---------- Troy, filled in ----------
do $$
declare s uuid; r record; pid uuid;
begin
  select id into s from public.schools where 'rpi.edu' = any (email_domains);
  if s is null then return; end if;
  for r in select * from (values
  ('Prospect Park', 'outdoors', '8 min walk', 'the best sunset view over the hudson', 'park', array['outdoors','date','active'], 'https://rallyu.app/demo/sunset.jpg', null, 42.7262, -73.6812),
  ('Poestenkill Gorge', 'outdoors', '15 min walk', 'a hidden waterfall a few blocks from downtown', 'waterfall', array['outdoors','date'], 'https://rallyu.app/demo/river.jpg', null, 42.7195, -73.679),
  ('Frear Park', 'outdoors', '7 min drive', 'nature trails, a pond and a pagoda up north', 'park', array['outdoors','active'], 'https://rallyu.app/demo/leaves.jpg', null, 42.748, -73.665),
  ('Peebles Island State Park', 'outdoors', '15 min bike', 'river loop where the mohawk meets the hudson', 'state park', array['outdoors','active'], 'https://rallyu.app/demo/river.jpg', null, 42.783, -73.683),
  ('Oakwood Cemetery', 'outdoors', '10 min bike', 'quiet paths, Uncle Sam''s grave and a view over the whole city', 'scenic overlook', array['explore','outdoors','date'], 'https://rallyu.app/demo/tree.jpg', null, 42.76, -73.668),
  ('Uncle Sam Bike Trail', 'outdoors', '10 min walk', 'paved trail along the old rail line', 'bike path', array['active','outdoors'], 'https://rallyu.app/demo/leaves.jpg', null, null, null),
  ('Knickerbacker Park', 'outdoors', '8 min drive', 'track, courts and an outdoor fitness court', 'track + courts', array['active'], 'https://rallyu.app/demo/jump.jpg', null, null, null),
  ('Troy Waterfront Farmers Market', 'food', 'downtown', 'saturday mornings, year-round · indoors at the Atrium in winter', 'every saturday', array['weekly','date','food'], 'https://rallyu.app/demo/cheesecake.jpg', 'every sat · 9 am', 42.7315, -73.6905),
  ('Troy Night Out', 'other', 'downtown', 'shops and galleries stay open late, live music on the street', 'last friday monthly', array['weekly','date','explore'], 'https://rallyu.app/demo/street.jpg', 'last friday of the month · 5 pm', null, null),
  ('Superior Merchandise Co.', 'coffee', '16 min walk', 'coffee bar inside a design shop', 'coffee + design shop', array['cafe','rain'], 'https://rallyu.app/demo/peoples.jpg', null, null, null),
  ('Spillin'' the Beans', 'coffee', '16 min walk', 'cozy espresso spot, good for an afternoon of work', 'coffee', array['cafe','rain'], 'https://rallyu.app/demo/street.jpg', null, null, null),
  ('Kuma Ani', 'coffee', '14 min walk', 'boba, japanese snacks and anime merch', 'anime café', array['cafe','rain','date'], 'https://rallyu.app/demo/costume.jpg', null, null, null),
  ('The Placid Baker', 'coffee', '17 min walk', 'croissants and bread worth the walk', 'bakery', array['cafe'], 'https://rallyu.app/demo/cheesecake.jpg', null, null, null),
  ('Lucas Confectionery', 'food', '18 min walk', 'small plates and candlelight · 21+', 'wine + cheese bar', array['food','date'], 'https://rallyu.app/demo/concert.jpg', null, null, null),
  ('Dinosaur Bar-B-Que', 'food', '18 min walk', 'riverside bbq, big portions', 'bbq', array['food'], 'https://rallyu.app/demo/street.jpg', null, null, null),
  ('Famous Lunch', 'food', '14 min walk', 'troy''s mini hot dogs · a local classic', 'diner', array['food'], 'https://rallyu.app/demo/peoples.jpg', null, null, null),
  ('Market Block Books', 'food', '18 min walk', 'staff picks and a great used section', 'indie bookstore', array['food','rain','date'], 'https://rallyu.app/demo/leaves.jpg', null, null, null),
  ('Rare Form Brewing', 'night', '15 min walk', 'board games and local beer · 21+', 'brewery', array['food','rain','fun'], 'https://rallyu.app/demo/concert.jpg', null, null, null),
  ('The Arts Center', 'night', '18 min walk', 'drop-in pottery, painting and workshops', 'classes + gallery', array['fun','rain','date'], 'https://rallyu.app/demo/pumpkin.jpg', null, null, null),
  ('Troy Public Library', 'other', '12 min walk', 'free events and a beautiful old reading room', 'library', array['rain'], 'https://rallyu.app/demo/leaves.jpg', null, null, null),
  ('No Fun', 'night', 'downtown', 'local bands, dj nights and comedy', 'bar + music venue', array['fun'], 'https://rallyu.app/demo/concert.jpg', null, null, null),
  ('Troy Savings Bank Music Hall', 'night', 'downtown', 'famous acoustics, touring acts', 'concert hall', array['fun','date'], 'https://rallyu.app/demo/concert.jpg', null, null, null),
  ('Proctors Collar City', 'night', 'river st', 'shows and events in a restored hall', 'theater + venue', array['fun'], 'https://rallyu.app/demo/street.jpg', null, null, null),
  ('Hangar on the Hudson', 'night', 'river st', 'small shows and open mics', 'music venue', array['fun'], 'https://rallyu.app/demo/concert.jpg', null, null, null),
  ('River Street', 'food', '18 min walk', 'victorian storefronts, vintage shops and the riverfront', 'historic main street', array['explore','food','date'], 'https://rallyu.app/demo/street.jpg', null, null, null),
  ('Hart-Cluett Museum', 'other', '14 min walk', 'troy history inside a federal-style townhouse', 'history museum', array['explore','rain'], 'https://rallyu.app/demo/leaves.jpg', null, null, null),
  ('Burden Iron Works Museum', 'other', '8 min drive', 'the ironworks that built troy, in south troy', 'industrial museum', array['explore'], 'https://rallyu.app/demo/street.jpg', null, null, null)
  ) as v(name, category, area, blurb, kind_label, tags, image_path, when_text, lat, lng) loop
    select id into pid from public.places where school_id = s and lower(name) = lower(r.name);
    if pid is null then
      insert into public.places (school_id, name, category, area, blurb, kind_label, tags, image_path, when_text, lat, lng)
        values (s, r.name, r.category, r.area, r.blurb, r.kind_label, r.tags, r.image_path, r.when_text, r.lat, r.lng);
    else
      update public.places set area = r.area, blurb = r.blurb, kind_label = r.kind_label, tags = r.tags, image_path = r.image_path, when_text = r.when_text,
        lat = coalesce(r.lat, lat), lng = coalesce(r.lng, lng) where id = pid;
    end if;
  end loop;
  -- places from the first list that the new one doesn't cover get tags from their category
  update public.places set tags = case category when 'food' then array['food'] when 'coffee' then array['cafe'] when 'outdoors' then array['outdoors'] when 'shops' then array['food'] when 'night' then array['fun'] else array['explore'] end
   where school_id = s and tags = '{}';
  insert into public.place_acts (place_id, label, sample_up)
    select p.id, v.label, v.n from (values
  ('Prospect Park', 'watch the sunset', 71),
  ('Prospect Park', 'picnic', 30),
  ('Prospect Park', 'disc golf', 18),
  ('Poestenkill Gorge', 'see the falls', 41),
  ('Poestenkill Gorge', 'take photos', 15),
  ('Frear Park', 'trail walk', 34),
  ('Frear Park', 'feed the ducks', 12),
  ('Peebles Island State Park', 'run the loop', 38),
  ('Peebles Island State Park', 'go for a walk', 22),
  ('Oakwood Cemetery', 'sunset walk', 27),
  ('Uncle Sam Bike Trail', 'bike it', 19),
  ('Uncle Sam Bike Trail', 'go for a run', 14),
  ('Knickerbacker Park', 'pickup basketball', 20),
  ('Knickerbacker Park', 'run the track', 11),
  ('Troy Waterfront Farmers Market', 'grab breakfast', 62),
  ('Troy Waterfront Farmers Market', 'buy flowers', 20),
  ('Troy Night Out', 'wander river st', 48),
  ('Superior Merchandise Co.', 'study spot', 22),
  ('Spillin'' the Beans', 'study spot', 18),
  ('Kuma Ani', 'get boba', 25),
  ('The Placid Baker', 'weekend pastry', 21),
  ('Lucas Confectionery', 'date night', 33),
  ('Dinosaur Bar-B-Que', 'group dinner', 40),
  ('Famous Lunch', 'late lunch', 26),
  ('Market Block Books', 'browse', 17),
  ('Rare Form Brewing', 'trivia', 15),
  ('The Arts Center', 'pottery class', 24),
  ('Troy Public Library', 'quiet afternoon', 13),
  ('River Street', 'vintage shopping', 29),
  ('River Street', 'coffee crawl', 17),
  ('Hart-Cluett Museum', 'free first visit', 9),
  ('Burden Iron Works Museum', 'history nerd trip', 7)
    ) as v(name, label, n) join public.places p on p.school_id = s and lower(p.name) = lower(v.name)
  on conflict do nothing;
  -- two sample visits from demo students
  insert into public.visits (school_id, author_id, place, category, caption, image_path, place_id, created_at)
    select s, d.id, p.name, 'outdoors', v.cap, v.img, p.id, now() - v.ago
      from (values ('demo.maya@rpi.edu', 'Poestenkill Gorge', 'the falls after the rain were unreal. go after a rainy day, it''s 10x louder. 5 min from river st', 'https://rallyu.app/demo/river.jpg', interval '1 day'),
                   ('demo.dev@rpi.edu', 'Troy Waterfront Farmers Market', 'the cider donuts sell out by 11 · bring cash for the small stands', 'https://rallyu.app/demo/cheesecake.jpg', interval '3 days')) as v(email, place, cap, img, ago)
      join public.profiles d on d.school_email = v.email join public.places p on p.school_id = s and p.name = v.place
     where not exists (select 1 from public.visits x where x.author_id = d.id and x.place_id = p.id);
end $$;
