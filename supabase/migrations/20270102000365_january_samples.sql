-- The older samples have all gone by, so campus had nothing in events or tasks to look at. A few more, from the same sample
-- accounts as the rest (remove_demo_data() still takes every one of them with it). Nothing goes in that's already there.
do $$
declare sch uuid; ppl uuid[]; base timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
begin
  select id into sch from public.schools where short_name = 'RPI';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%' and (sch is null or school_id = sch);
  if sch is null or coalesce(cardinality(ppl), 0) < 10 then return; end if;

  insert into public.events (school_id, host_user_id, created_by, title, description, starts_at, ends_at, location_name, cover_path)
  select sch, ppl[n], ppl[n], t, d, base + make_interval(days => dy, hours => h), base + make_interval(days => dy, hours => h + 2), w, 'https://rallyu.app/demo/' || c
    from (values (1, 'snow day soccer', 'boots on, no skill needed. we play until we can''t feel our feet', 4, 15, 'the ''86 field', 'ev/soccer2.jpg'),
      (2, 'board games and hot chocolate', 'bring a game if you have a good one', 3, 19, 'Mother''s', 'ev/boardgames2.jpg'),
      (3, 'sunrise hike', 'carpool at 6. back in time for brunch', 8, 6, 'the Approach', 'ev/hike2.jpg'),
      (4, 'open mic', 'five minutes each. songs, jokes, whatever you have', 10, 20, 'Mother''s', 'ev/mic2.jpg'),
      (5, 'pancakes at midnight', 'first week is over. we have a griddle', 6, 23, 'the quad', 'ev/pancakes.jpg'),
      (6, 'night run', 'easy three miles, lights on', 5, 20, 'the Armory', 'ev/nightrun.jpg')) as v(n, t, d, dy, h, w, c)
   where not exists (select 1 from public.events e where e.title = v.t and e.created_by = any (ppl) and e.starts_at > now());

  insert into public.tasks (school_id, poster_id, title, details, kind, pay_cents, location_name, due_at, est_minutes, paid_held, photo_paths)
  select sch, ppl[n], t, d, 'service', p, w, base + make_interval(days => dy, hours => h), m, true, case when c is null then '{}'::text[] else array['https://rallyu.app/demo/' || c] end
    from (values (7, 'dig my car out', 'it''s the grey one by the corner. shovel''s on the porch', 2500, '15th St', 3, 12, 30, null),
      (8, 'help me carry a couch up two floors', 'two people would be perfect', 3000, 'Sage Ave', 4, 16, 30, null),
      (9, 'photos for my linkedin', 'twenty minutes outside, one nice shirt', 2000, 'the library', 7, 14, 20, 'ev/photog.jpg'),
      (10, 'bring me a coffee during lab', 'large, oat milk, i will love you forever', 800, 'JEC', 5, 10, 15, 'ev/coffee.jpg')) as v(n, t, d, p, w, dy, h, m, c)
   where not exists (select 1 from public.tasks x where x.title = v.t and x.poster_id = any (ppl) and x.status = 'open' and x.due_at > now());

  if not exists (select 1 from public.services where school_id = sch and active and category not in ('photo', 'music')) then
    insert into public.services (school_id, provider_id, title, description, category, price_cents, duration_min, location_name, photo_paths) values
      (sch, ppl[2], 'Calc and physics help', 'I TA''d both. We go over your homework until it makes sense.', 'tutoring', 2000, 60, 'the library', array['https://rallyu.app/demo/ev/news2.jpg']),
      (sch, ppl[6], 'Haircuts in my kitchen', 'Fades, trims and fixing what you did yourself.', 'hair', 1800, 40, 'College Ave', '{}');
  end if;
end $$;
