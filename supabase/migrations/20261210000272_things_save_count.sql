-- One button on a thing: save it. The count people see is how many saved it, and it's what ranks the catalog
-- (alongside photos and people who did it). Upvotes on things are folded into saves and the button goes away.
-- Also: things you saved a few days ago and haven't posted, so the catalog can ask "did you go?".
insert into public.bucket_items (user_id, label, thing_id)
select v.user_id, left(t.name, 60), t.id from public.thing_votes v join public.things t on t.id = v.thing_id
on conflict (user_id, label) do nothing;

create or replace function public.thing_saves(t uuid) returns int language sql stable security definer set search_path = public as $$
  select (select sample_up from things where id = t) + (select count(*) from bucket_items where thing_id = t)::int
$$;

create or replace function public.things_catalog() returns jsonb language sql stable security definer set search_path = public as $$
  with t as (
    select th.*,
      (select count(*) from visits v where v.thing_id = th.id and v.image_path is not null and v.created_at > now() - interval '60 days') as fresh,
      (select count(distinct v.author_id) from visits v where v.thing_id = th.id) as people,
      (select count(*) from place_acts a join places p on p.id = a.place_id where p.school_id = th.school_id and not p.hidden and lower(a.label) = lower(th.name)) as places,
      public.thing_saves(th.id) as up,
      th.months is null or extract(month from now())::int = any (th.months) as in_season
    from things th where th.school_id = public.my_school() and not th.hidden
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'category', t.category, 'blurb', t.blurb, 'anywhere', t.anywhere, 'in_season', t.in_season, 'seasonal', t.months is not null,
      'fresh', t.fresh, 'people', t.people, 'places', t.places, 'up', t.up,
      'photo', (select v.image_path from visits v where v.thing_id = t.id and v.image_path is not null order by v.created_at desc limit 1),
      'place_photo', (select p.image_path from place_acts a join places p on p.id = a.place_id where p.school_id = t.school_id and lower(a.label) = lower(t.name) and p.image_path is not null order by p.rank nulls last limit 1),
      'voted', false,
      'saved', exists (select 1 from bucket_items b where b.thing_id = t.id and b.user_id = auth.uid() and b.done_at is null),
      'saved_at', (select b.created_at from bucket_items b where b.thing_id = t.id and b.user_id = auth.uid() and b.done_at is null),
      'done', exists (select 1 from visits v where v.thing_id = t.id and v.author_id = auth.uid()),
      'friends', coalesce((select jsonb_agg(f) from (select distinct on (v.author_id) p.id, p.full_name, p.avatar_path from visits v join profiles p on p.id = v.author_id
          where v.thing_id = t.id and v.author_id <> auth.uid() and public.are_friends(auth.uid(), v.author_id) order by v.author_id, v.created_at desc limit 3) f), '[]'))
    order by (t.fresh * 3 + t.people * 2 + t.up + case when t.in_season and t.months is not null then 6 else 0 end) desc, t.name), '[]')
  from t where t.in_season or t.fresh > 0
$$;

create or replace function public.thing_page(t uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare th things;
begin
  select * into th from things where id = t and school_id = public.my_school() and not hidden;
  if th.id is null then return null; end if;
  return jsonb_build_object('id', th.id, 'name', th.name, 'category', th.category, 'blurb', th.blurb, 'anywhere', th.anywhere, 'months', th.months,
    'up', public.thing_saves(t), 'voted', false,
    'saved', exists (select 1 from bucket_items b where b.thing_id = t and b.user_id = auth.uid() and b.done_at is null),
    'done', exists (select 1 from visits v where v.thing_id = t and v.author_id = auth.uid()),
    'people', (select count(distinct author_id) from visits where thing_id = t),
    'photos', coalesce((select jsonb_agg(x order by x ->> 'at' desc) from (
        select jsonb_build_object('id', v.id, 'image_path', v.image_path, 'caption', v.caption, 'at', v.created_at, 'place', case when v.place_id is not null then v.place end, 'place_id', v.place_id,
          'by', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path)) x
        from visits v join profiles p on p.id = v.author_id where v.thing_id = t and v.image_path is not null and p.deleted_at is null order by v.created_at desc limit 30) z), '[]'),
    'places', coalesce((select jsonb_agg(x order by (x ->> 'went')::int desc, (x ->> 'up')::int desc) from (
        select jsonb_build_object('id', pl.id, 'name', pl.name, 'area', pl.area, 'image_path', pl.image_path, 'cover', public.place_cover(pl.id), 'lat', pl.lat, 'lng', pl.lng, 'when_text', pl.when_text,
          'up', a.sample_up + (select count(*) from place_act_votes v where v.act_id = a.id),
          'went', (select count(distinct v.author_id) from visits v where v.place_id = pl.id and v.thing_id = t)) x
        from place_acts a join places pl on pl.id = a.place_id where pl.school_id = th.school_id and not pl.hidden and lower(a.label) = lower(th.name)) z), '[]'),
    'challenges', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'goal', c.goal, 'unit', c.unit)) from challenges c
        where c.thing_name is not null and lower(c.thing_name) = lower(th.name) and not c.hidden and (c.school_id is null or c.school_id = th.school_id) and (c.ends_at is null or c.ends_at > now())), '[]'));
end $$;
revoke all on function public.thing_saves(uuid) from anon, public;

-- a school that joins later starts with the same starter things
create or replace function public.seed_school_things(s uuid) returns void language sql security definer set search_path = public as $$
  insert into things (school_id, name, category, blurb, anywhere, months, sample_up)
  select s, n, c, b, true, m, u from (values
    ('stargazing', 'outdoors', 'find the darkest spot you can and lie down', null::int[], 6),
    ('sunrise', 'outdoors', 'set an alarm, bring something warm', null, 9),
    ('picnic', 'chill', 'a blanket and whatever the dining hall lets you take', array[4,5,6,7,8,9,10], 7),
    ('thrifting', 'chill', 'the best finds are never where you look first', null, 8),
    ('game night', 'chill', 'cards, a board game, too many snacks', null, 6),
    ('bonfire', 'night', 'someone always brings a guitar', array[9,10,11,4,5], 5),
    ('night walk', 'outdoors', 'the campus is different after midnight', null, 4),
    ('cook a big dinner', 'food', 'pick a recipe that''s too ambitious', null, 5),
    ('sledding', 'seasonal', 'a dining tray works if you''re brave', array[12,1,2], 7),
    ('skiing', 'seasonal', 'day trips and night skiing nearby', array[12,1,2,3], 8),
    ('ice skating', 'seasonal', 'rink or pond, rentals usually on site', array[12,1,2], 6),
    ('apple picking', 'seasonal', 'cider donuts are the actual point', array[9,10], 7),
    ('swimming', 'active', 'lake, pool or river (carefully)', array[6,7,8], 4),
    ('road trip', 'outdoors', 'a full tank and a playlist', null, 6),
    ('volunteering', 'culture', 'an afternoon that helps somebody', null, 3)) v(n, c, b, m, u)
  on conflict (school_id, lower(name)) do nothing
$$;
create or replace function public.schools_seed_things() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.seed_school_things(new.id); return null; end $$;
drop trigger if exists schools_seed_things on public.schools;
create trigger schools_seed_things after insert on public.schools for each row execute function public.schools_seed_things();
do $$ declare s record; begin for s in select id from public.schools loop perform public.seed_school_things(s.id); end loop; end $$;
revoke all on function public.seed_school_things(uuid) from anon, public;
