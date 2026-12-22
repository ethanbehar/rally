-- More sample events on the sample campus, so an org's events list has something in it: three from Touch Grass
-- Collective (one co-hosted with another sample org) and one each from two other sample orgs.
do $$
declare demo uuid; tg uuid; others uuid[]; host uuid; base text := 'https://rallyu.app/demo/'; d0 timestamptz;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  select id, created_by into tg, host from public.orgs where school_id = demo and slug = 'demo-touchgrass';
  if tg is null then return; end if;
  others := array(select id from public.orgs where school_id = demo and id <> tg order by created_at limit 2);
  d0 := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
  perform set_config('rally.bypass', 'on', true);
  insert into public.events (school_id, org_id, host_user_id, title, description, starts_at, ends_at, location_name, cover_path, created_by, comments_on, cohost_org_ids)
  select demo, v.org, host, v.title, v.description, d0 + v.starts, d0 + v.starts + v.len, v.place, base || v.pic, host, true, v.co
  from (values
    (tg, 'Sunset picnic on the hill', 'blankets out at five. bring one thing to share.', interval '3 days 17 hours', interval '2 hours', 'the hill behind the library', 'ev/pancakes.jpg', '{}'::uuid[]),
    (tg, 'Stargazing night', 'telescopes, hot chocolate and someone who knows the constellations.', interval '6 days 21 hours', interval '2 hours', 'the ''86 field', 'ev/nightrun2.jpg', case when cardinality(others) > 0 then array[others[1]] else '{}'::uuid[] end),
    (tg, 'Hammock meetup', 'we have 12 spare hammocks. first come, first hung.', interval '9 days 14 hours', interval '3 hours', 'the grove by the quad', 'ev/hike2.jpg', '{}'::uuid[]),
    (coalesce(others[1], tg), 'Open board game night', 'every table has a teacher. snacks on us.', interval '4 days 19 hours', interval '3 hours', 'the Union, room 3202', 'ev/boardgames.jpg', '{}'::uuid[]),
    (coalesce(others[2], tg), 'Trail run and bagels', 'three easy miles, then bagels. all paces.', interval '5 days 9 hours', interval '90 minutes', 'meet at the Union steps', 'ev/trail.jpg', '{}'::uuid[])
  ) as v(org, title, description, starts, len, place, pic, co)
  where not exists (select 1 from public.events e where e.school_id = demo and e.title = v.title);
end $$;
