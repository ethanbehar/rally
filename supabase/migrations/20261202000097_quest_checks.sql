-- Quests you have to actually go on. Rating a stop checks your phone's location: at the place, it counts (progress,
-- the leaderboard, a "was there" stamp). Not there, you can still say "I've been before" and score it, which goes into
-- the ranking but not your progress. You can't log two stops within a few minutes of each other. Plus a one-tap
-- "pick your favorite" for people who already have one, and admin tools to place things on the map.

-- map coordinates for places that had none, from OpenStreetMap (photon), checked by name
update public.places p set lat = v.lat, lng = v.lng from (values
  ('7fdb6899-7046-4b1a-8d48-121a1fd4361c'::uuid, 42.7360113, -73.6760351),
  ('45a9199f-88a2-4765-a2af-befb0002d460'::uuid, 42.6412155, -73.7412791),
  ('178087e3-0595-4efa-91f7-69759aeaefe5'::uuid, 42.7249605, -73.6906567),
  ('1fd5c865-3c27-4bf7-bfdb-f94fc5be66dd'::uuid, 42.7358591, -73.6878974),
  ('d9af60c9-bb57-442d-9535-4f2e524d1443'::uuid, 42.7057176, -73.6853677),
  ('c100a59f-0e96-4887-83a5-f3f1a1d31459'::uuid, 42.7313242, -73.6931224),
  ('265718a8-b30c-4714-8c79-d0ce7b41200c'::uuid, 42.7265317, -73.6927444),
  ('bea940b6-61f3-4cda-bc70-314196a716f6'::uuid, 42.6896022, -73.8499955),
  ('b871d1a2-7753-4757-8323-14d664fc81ce'::uuid, 42.7232534, -73.6906797),
  ('28cebc5a-dee0-4659-8149-feb2a1f2a587'::uuid, 42.7286813, -73.6890222),
  ('1e2b6a11-9b11-434c-9479-30fafc453aa4'::uuid, 42.7305119, -73.6931811),
  ('5e2ff5f7-1ab5-41c8-8752-d2ec8b2487d4'::uuid, 42.7304322, -73.6909047),
  ('88acebd7-d4eb-49e0-9e06-f6e5232193a7'::uuid, 42.7842595, -73.4513805),
  ('cbc06524-4cf1-4b79-adc6-c9c5ca8f7a11'::uuid, 42.738895, -73.6601413),
  ('9678d27c-c4de-4357-951e-92dd9787dc8f'::uuid, 42.7309131, -73.6930813),
  ('0a9c0556-c2ff-4f1a-8409-e417408a83b1'::uuid, 42.5442494, -73.2862172),
  ('47a06e9b-7bd3-4898-918e-6acced322275'::uuid, 42.7307545, -73.6889841),
  ('b3075f2e-52f9-4ec2-93ef-4e47698684f3'::uuid, 42.7282079, -73.6872794),
  ('d89f8e41-1b87-4a59-b3a5-a99b3efa60e0'::uuid, 42.7274429, -73.6899943),
  ('4a132a92-3e84-4228-a6ed-15a09e070226'::uuid, 42.7313021, -73.6911394),
  ('8e56473b-4f70-4e13-9e45-eda3a6c21b99'::uuid, 42.7311909, -73.6914047),
  ('799fce3b-9fbd-4f4b-b87c-5e78e8c53d88'::uuid, 42.7287574, -73.6894358),
  ('f80827ab-fada-43a2-b5c8-37e6170626dc'::uuid, 42.732288, -73.690176),
  ('6dcc68ba-332e-410d-80a5-bb79ed803bfb'::uuid, 42.731223, -73.6878777),
  ('064e955a-e885-4d0f-bb7f-8a891d5e7c16'::uuid, 42.7308904, -73.6879303),
  ('6536d904-f54c-4691-80bd-b3e5a5837723'::uuid, 42.7322231, -73.6909899),
  ('92235fed-ab41-4c8c-8248-e0c3f7afa8ba'::uuid, 42.7361137, -73.6874636),
  ('c97709dd-8d2e-423c-9832-228518eec803'::uuid, 42.7307088, -73.69388),
  ('d7ef888f-6461-47ea-acf7-521723bcbb67'::uuid, 42.7322713, -73.6883927),
  ('1b32fe3c-8f12-4b19-ad17-e50c1191085c'::uuid, 42.7378784, -73.6871197),
  ('52a31efe-b68a-409b-b304-638a219e9ac8'::uuid, 42.727601, -73.6894402),
  ('5cf191b4-e86c-44ae-a058-a166a48f2f49'::uuid, 42.7298918, -73.6940927),
  ('3b0b57f1-78b3-4a17-a60d-23ca181d6320'::uuid, 42.6463258, -74.0084004),
  ('e1524451-0fde-49f1-af77-b358ee2f7b1b'::uuid, 42.7314719, -73.6907961),
  ('d86076a7-6be3-49d7-b030-94e48d49980a'::uuid, 42.7284093, -73.6907731),
  ('b3ab6674-e230-4d9a-9eec-5dc4746947b1'::uuid, 42.7305966, -73.6905661),
  ('547840c3-d5ca-4a4b-b257-657f80073f3e'::uuid, 42.7314593, -73.6907015),
  ('2ffcf7a2-d855-4b69-9d5d-342e82aa4bad'::uuid, 42.7303458, -73.6913962),
  ('7019440c-1448-4680-8fc8-fbc5c43461b7'::uuid, 42.729101, -73.6893643),
  ('bfc55f3e-a3bb-4436-9105-413b9a5d2f9b'::uuid, 42.7267438, -73.6890485),
  ('9c3d41c5-db9b-4e7c-8354-786a07d4debd'::uuid, 42.7289418, -73.689669),
  ('b9a44c2b-6e8c-498e-96db-0c2683bf60cb'::uuid, 42.7288157, -73.6768863),
  ('5102fd9c-a552-4b66-9a7b-5eb44b67bd45'::uuid, 42.7401318, -73.6860891),
  ('9b29697a-fa8d-4210-807c-a1dcd6214a41'::uuid, 42.7415333, -73.6506499),
  ('09386cd8-a92a-4d01-af5d-55e4fec00b0c'::uuid, 42.7427328, -73.6694281),
  ('4c361f52-5b80-4814-918e-6c0ed68ba8e2'::uuid, 42.7440404, -73.6438741),
  ('0ea9faca-9852-4c87-b158-083c0281b40a'::uuid, 42.7735682, -73.6775309),
  ('854bce31-e347-40e6-a442-f9a80111d038'::uuid, 42.7365584, -73.6758519),
  ('d5919445-b58d-406e-817e-91419b60cd6d'::uuid, 42.7268536, -73.6789665),
  ('a8368b4a-a2b2-48fb-90fc-c616d6a8dae4'::uuid, 42.7100265, -73.6989594),
  ('268fcca0-8795-4a81-b766-8c073e5d2b6a'::uuid, 42.7312692, -73.6910816),
  ('7f93971c-af6f-47dd-b746-383bec5f1c43'::uuid, 42.7222862, -73.5985983),
  ('4dfc7e72-4a3e-4476-abf3-883fc8f9c3df'::uuid, 42.7290156, -73.689656),
  ('0d452ff4-0079-49a3-a63f-c1cfc0bfea5d'::uuid, 42.7451191, -73.684385),
  ('da38e47c-4b94-4d61-952b-b653ab89babb'::uuid, 42.72948, -73.6922523),
  ('d934759e-6000-4ba0-b044-6936810b3d34'::uuid, 42.6551638, -73.9729844),
  ('eb49fa6d-2b8d-4f0d-a3b2-4d26840e133b'::uuid, 42.7606333, -73.6751398),
  ('c999e626-7c2a-4370-9913-f2ebdf289b68'::uuid, 42.7279633, -73.6919577),
  ('bb1ca24b-a803-4d2f-a89e-f2c5545ad287'::uuid, 42.7668082, -73.6703541),
  ('e943ac4b-55aa-4d7b-abca-520e829fcaa6'::uuid, 42.7388941, -73.6773839)
) as v(id, lat, lng) where p.id = v.id and p.lat is null;

alter table public.quest_marks add column if not exists verified boolean not null default false;
update public.quest_marks set verified = true where user_id in (select id from public.profiles where school_email like 'demo.%');

-- favorites, before or alongside the quest: one pick each
create table if not exists public.quest_picks (
  quest_id   uuid not null references public.quests (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  place_id   uuid not null references public.places (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (quest_id, user_id)
);
alter table public.quest_picks enable row level security;
drop policy if exists quest_picks_admin on public.quest_picks;
create policy quest_picks_admin on public.quest_picks for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.quest_pick(qid uuid, p uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.quest_stops s join public.quests q on q.id = s.quest_id where s.quest_id = qid and s.place_id = p and q.school_id = public.my_school()) then raise exception 'not found'; end if;
  insert into public.quest_picks (quest_id, user_id, place_id) values (qid, auth.uid(), p)
    on conflict (quest_id, user_id) do update set place_id = excluded.place_id, created_at = now();
end $$;

-- metres between two points
create or replace function public.metres(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision) returns double precision
language sql immutable as $$ select sqrt(power((a_lat - b_lat) * 111000, 2) + power((a_lng - b_lng) * 111000 * cos(radians(a_lat)), 2)) $$;

drop function if exists public.quest_mark(uuid, uuid, int, text);
create or replace function public.quest_mark(qid uuid, p uuid, score_ int default null, note_ text default null, la double precision default null, ln double precision default null, before_ boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q public.quests; pl public.places; here boolean := false; vid uuid; prev public.quest_marks;
begin
  select * into q from public.quests where id = qid and school_id = public.my_school() and not hidden;
  if not found or not exists (select 1 from public.quest_stops where quest_id = qid and place_id = p) then raise exception 'not found'; end if;
  if q.ends_at is not null and q.ends_at < now() then raise exception 'this quest is over'; end if;
  if q.verb = 'rate' and (score_ is null or score_ not between 1 and 10) then raise exception 'pick a score from 1 to 10'; end if;
  select * into pl from public.places where id = p;
  here := la is not null and ln is not null and pl.lat is not null and public.metres(la, ln, pl.lat, pl.lng) < 200;
  if not here and not before_ then
    return jsonb_build_object('here', false, 'far', case when la is not null and pl.lat is not null then round(public.metres(la, ln, pl.lat, pl.lng)) end, 'located', pl.lat is not null);
  end if;
  select * into prev from public.quest_marks where quest_id = qid and place_id = p and user_id = auth.uid();
  if here and not coalesce(prev.verified, false) and exists (select 1 from public.quest_marks m where m.quest_id = qid and m.user_id = auth.uid() and m.verified and m.place_id <> p and m.created_at > now() - interval '5 minutes') then
    raise exception 'one stop at a time · try again in a few minutes';
  end if;
  insert into public.quest_members (quest_id, user_id) values (qid, auth.uid()) on conflict do nothing;
  insert into public.quest_marks (quest_id, place_id, user_id, score, note, verified) values (qid, p, auth.uid(), score_, nullif(left(btrim(coalesce(note_, '')), 140), ''), here)
    on conflict (quest_id, place_id, user_id) do update set score = excluded.score, note = coalesce(excluded.note, quest_marks.note),
      verified = quest_marks.verified or excluded.verified, created_at = case when excluded.verified and not quest_marks.verified then now() else quest_marks.created_at end;
  if here and not coalesce(prev.verified, false) then vid := public.place_check_in(p, null, null, null, la, ln); end if;
  return jsonb_build_object('here', here, 'visit', vid);
end $$;

create or replace function public.quests_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'slug', q.slug, 'title', q.title, 'blurb', q.blurb, 'cover_path', q.cover_path, 'verb', q.verb, 'ends_at', q.ends_at,
      'stops', (select count(*) from public.quest_stops s where s.quest_id = q.id),
      'mine', (select count(*) from public.quest_marks m where m.quest_id = q.id and m.user_id = auth.uid() and m.verified),
      'joined', exists (select 1 from public.quest_members m where m.quest_id = q.id and m.user_id = auth.uid()),
      'people', (select count(*) from public.quest_members m where m.quest_id = q.id),
      'friends', (select count(*) from public.quest_members m where m.quest_id = q.id and public.are_friends(auth.uid(), m.user_id))
    ) order by q.starts_at desc), '[]'::jsonb)
  from public.quests q
  where q.school_id = public.my_school() and not q.hidden and q.starts_at <= now() and (q.ends_at is null or q.ends_at > now() - interval '3 days')
$$;

create or replace function public.quest_detail(qid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with q as (select * from public.quests where id = qid and school_id = public.my_school() and (not hidden or public.is_admin())),
  st as (
    select p.id, p.name, p.area, p.image_path, p.lat, p.lng, public.place_cover(p.id) as cover, s.sort,
           (select m.score from public.quest_marks m where m.quest_id = qid and m.place_id = p.id and m.user_id = auth.uid()) as my_score,
           exists (select 1 from public.quest_marks m where m.quest_id = qid and m.place_id = p.id and m.user_id = auth.uid() and m.verified) as done,
           exists (select 1 from public.quest_marks m where m.quest_id = qid and m.place_id = p.id and m.user_id = auth.uid() and not m.verified) as before,
           (select round(avg(m.score)::numeric, 1) from public.quest_marks m where m.quest_id = qid and m.place_id = p.id and m.score is not null) as avg,
           (select count(*) from public.quest_marks m where m.quest_id = qid and m.place_id = p.id) as n,
           (select count(*) from public.quest_picks k where k.quest_id = qid and k.place_id = p.id) as picks,
           coalesce((select jsonb_agg(jsonb_build_object('name', split_part(pr.full_name, ' ', 1), 'score', m.score, 'note', m.note) order by m.created_at desc)
              from public.quest_marks m join public.profiles pr on pr.id = m.user_id
             where m.quest_id = qid and m.place_id = p.id and m.user_id <> auth.uid() and public.are_friends(auth.uid(), m.user_id)), '[]'::jsonb) as friends
      from public.quest_stops s join public.places p on p.id = s.place_id
     where s.quest_id = qid),
  board as (
    select m.user_id, count(*) as n, max(m.created_at) as last
      from public.quest_marks m join public.profiles pr on pr.id = m.user_id
     where m.quest_id = qid and m.verified and pr.deleted_at is null and pr.suspended_at is null
     group by m.user_id)
  select case when not exists (select 1 from q) then null else jsonb_build_object(
    'quest', (select to_jsonb(q) - 'school_id' from q),
    'joined', exists (select 1 from public.quest_members m where m.quest_id = qid and m.user_id = auth.uid()),
    'people', (select count(*) from public.quest_members m where m.quest_id = qid),
    'stops', coalesce((select jsonb_agg(to_jsonb(st) order by st.sort, st.name) from st), '[]'::jsonb),
    'ranking', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'avg', st.avg, 'n', st.n) order by st.avg desc nulls last, st.n desc) from st where st.n > 0), '[]'::jsonb),
    'picks', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'n', st.picks) order by st.picks desc, st.name) from st), '[]'::jsonb),
    'my_pick', (select k.place_id from public.quest_picks k where k.quest_id = qid and k.user_id = auth.uid()),
    'board', coalesce((select jsonb_agg(jsonb_build_object('id', b.user_id, 'full_name', pr.full_name, 'avatar_path', pr.avatar_path, 'n', b.n,
                 'friend', public.are_friends(auth.uid(), b.user_id), 'me', b.user_id = auth.uid()) order by b.n desc, b.last)
              from (select * from board order by n desc, last limit 12) b join public.profiles pr on pr.id = b.user_id), '[]'::jsonb),
    'me', (select count(*) from public.quest_marks m where m.quest_id = qid and m.user_id = auth.uid() and m.verified)
  ) end
$$;

-- admins can put a place on the map (from an address lookup)
create or replace function public.admin_set_place_location(p uuid, la double precision, ln double precision) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.places set lat = la, lng = ln where id = p;
end $$;

grant execute on function public.quest_pick(uuid, uuid), public.quest_mark(uuid, uuid, int, text, double precision, double precision, boolean), public.quests_list(), public.quest_detail(uuid), public.admin_set_place_location(uuid, double precision, double precision) to authenticated;
grant select, insert, update, delete on public.quests, public.quest_stops to authenticated;
