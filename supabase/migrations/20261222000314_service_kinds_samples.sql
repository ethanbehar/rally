-- Services: two more kinds (food made to order, fitness), and the sample campus gets a few listings of every kind,
-- each with a picture and open times, so every tab on the services page has something in it.
alter table public.services drop constraint services_category_check;
alter table public.services add constraint services_category_check
  check (category in ('tutoring', 'hair', 'photo', 'tech', 'moving', 'music', 'food', 'fitness', 'other'));

do $$
declare demo uuid; who uuid[]; base text := 'https://rallyu.app/demo/'; r record; sid uuid; i int := 0; d int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  who := array(select id from public.profiles where school_id = demo and school_email like 'demo.%' order by created_at, id limit 40);
  if coalesce(cardinality(who), 0) = 0 then return; end if;
  perform set_config('rally.bypass', 'on', true);
  for r in select * from (values
    ('Organic chem I & II tutoring', 'mechanisms, synthesis, exam review. i bring practice problems.', 'tutoring', 3000, 60, 'Folsom Library', 'ev/conf2.jpg', array['orgo', 'exam prep']),
    ('Intro CS & data structures help', 'debugging with you, not for you. java, python, c.', 'tutoring', 2200, 45, 'DCC lounge or zoom', 'ev/hack3.jpg', array['cs1', 'python']),
    ('Fades, tapers & line-ups', 'clippers come to you. 30 minutes, cash or venmo.', 'hair', 2000, 30, 'Blitman Commons', 'ev/gear.jpg', array['fade', 'beard']),
    ('Silk press & blowouts', 'bring your own products if you have favourites.', 'hair', 4500, 120, 'my apartment, 15th St', 'ev/dance2.jpg', array['silk press']),
    ('Formal & date night photos', 'golden hour on campus, 25 edited photos.', 'photo', 4000, 45, 'the Approach', 'ev/photog.jpg', array['portraits']),
    ('Club event video recaps', 'one-minute recap for your instagram, back in 48 hours.', 'photo', 7500, 120, 'anywhere on campus', 'ev/film2.jpg', array['video', 'reels']),
    ('Laptop cleanup & screen repair', 'slow laptop, cracked screen, dead battery. parts at cost.', 'tech', 3500, 60, 'Barton Hall', 'ev/circuit.jpg', array['repair']),
    ('Resume & portfolio site in a weekend', 'a clean one-page site with your projects on it.', 'tech', 9000, 90, 'zoom', 'ev/hack2.jpg', array['website']),
    ('Two movers with a truck', 'dorm to apartment, storage runs. price is per hour.', 'moving', 6000, 60, 'anywhere in Troy', 'street.jpg', array['truck', 'storage']),
    ('Furniture assembly', 'desks, bed frames, shelves. i bring the tools.', 'moving', 2500, 60, 'on or near campus', 'ev/robot2.jpg', array['ikea']),
    ('Guitar lessons for beginners', 'acoustic or electric, songs you actually like.', 'music', 2500, 45, 'West Hall practice rooms', 'ev/mic2.jpg', array['guitar']),
    ('DJ for house parties & formals', 'my own speakers and lights. three hour sets.', 'music', 15000, 180, 'on or near campus', 'ev/dance.jpg', array['dj']),
    ('Homemade empanadas by the dozen', 'beef, chicken or cheese. order by thursday for the weekend.', 'food', 1800, 30, 'pickup at Quad', 'ev/pie2.jpg', array['dozen', 'pickup']),
    ('Custom birthday cakes', 'two days notice. tell me the flavour and what to write on it.', 'food', 3500, 30, 'pickup at Barton Hall', 'cheesecake.jpg', array['cake', 'custom']),
    ('Sunday meal prep, 5 lunches', 'chicken, rice and veg or a vegetarian box.', 'food', 4000, 30, 'pickup at Blitman', 'ev/bbq2.jpg', array['meal prep']),
    ('Lifting form check & program', 'squat, bench, deadlift. a four week plan after.', 'fitness', 2000, 60, 'the Mueller Center', 'ev/soccer2.jpg', array['lifting']),
    ('Couch to 5k running buddy', 'three runs a week, i keep your pace.', 'fitness', 1000, 40, 'meet at the Union', 'ev/nightrun.jpg', array['running']),
    ('Resume & cover letter review', 'marked up and back in a day, then a 20 minute call.', 'other', 1500, 30, 'zoom', 'ev/news.jpg', array['resume']),
    ('Hemming & small repairs', 'pants, zippers, buttons. back in two days.', 'other', 1200, 20, 'Nugent Hall', 'ev/boardgames2.jpg', array['sewing'])
  ) as v(title, description, category, price_cents, duration_min, location_name, pic, tags) loop
    i := i + 1;
    continue when exists (select 1 from public.services where school_id = demo and title = r.title);
    insert into public.services (school_id, provider_id, title, description, category, price_cents, duration_min, location_name, photo_paths, tags, created_at)
      values (demo, who[1 + (i * 3) % cardinality(who)], r.title, r.description, r.category, r.price_cents, r.duration_min, r.location_name, array[base || r.pic], r.tags, now() - (i || ' hours')::interval)
      returning id into sid;
    for d in 1..4 loop
      insert into public.service_slots (service_id, starts_at) values
        (sid, date_trunc('day', now()) + (d || ' days')::interval + interval '21 hours' + ((i % 3) || ' hours')::interval),
        (sid, date_trunc('day', now()) + (d || ' days')::interval + interval '24 hours' + ((i % 2) || ' hours')::interval)
      on conflict do nothing;
    end loop;
  end loop;
end $$;
