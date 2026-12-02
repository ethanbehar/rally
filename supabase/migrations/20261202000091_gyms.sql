-- Gyms around Troy, so the places page has somewhere to work out besides the Mueller Center.
alter table public.places drop constraint if exists places_category_check;
alter table public.places add constraint places_category_check check (category in ('food', 'coffee', 'outdoors', 'shops', 'night', 'fitness', 'other'));

do $$
declare s uuid; r record;
begin
  select id into s from public.schools where 'rpi.edu' = any (email_domains);
  if s is null then return; end if;
  for r in select * from (values
    ('Central Rock Gym', '547 River St', 'bouldering and roped climbing on the river, with yoga and a fitness area', 'climbing gym', array['gym','active','rain','date']),
    ('Crunch Fitness', '120 Hoosick St', 'big gym with classes, open late', 'gym', array['gym','active']),
    ('Planet Fitness', '660 Hoosick Rd', 'cheap membership, lots of machines', 'gym', array['gym','active']),
    ('Focusmaster Fitness', '828 Hoosick St', 'HIIT, boot camp, kickboxing and boxing classes · book ahead', 'boxing + HIIT', array['gym','active']),
    ('Troy YMCA', '2500 21st St', 'pool, courts and a gym', 'YMCA', array['gym','active','rain']),
    ('All Troy Athletic Club', '538 2nd Ave', 'neighborhood gym up in Lansingburgh', 'gym', array['gym','active']),
    ('Mueller Center', 'on campus', 'RPI''s gym · free with your ID', 'campus gym', array['gym','active','rain']),
    ('''87 Gymnasium', 'on campus', 'RPI courts for pickup and intramurals', 'campus courts', array['gym','active'])
  ) as v(name, area, blurb, kind_label, tags) loop
    if not exists (select 1 from public.places where school_id = s and lower(name) = lower(r.name)) then
      insert into public.places (school_id, name, category, area, blurb, kind_label, tags) values (s, r.name, 'fitness', r.area, r.blurb, r.kind_label, r.tags);
    end if;
  end loop;
end $$;
