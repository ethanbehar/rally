-- Farms and farm stands: hard to find on Google, open only in season. They go in the town guide (with the months
-- they're worth visiting) and the big u-pick ones become places on the student side with things to do there.
-- Details checked against each farm's listings in December 2026; each says to check before going.
-- Plus two sample auto repair shops in trusted pros (invented, 555 numbers, removed with the demo data).

alter table public.town_guide drop constraint if exists town_guide_kind_check;
alter table public.town_guide add constraint town_guide_kind_check check (kind in ('holiday', 'outdoors', 'market', 'festival', 'club', 'farm', 'other'));

do $$
declare s uuid; d uuid;
begin
  select id into s from public.schools where 'rpi.edu' = any (email_domains);
  if s is null then return; end if;
  select id into d from public.profiles where school_email like 'demo.%' and school_id = s order by school_email limit 1;

  if not exists (select 1 from public.town_guide where school_id = s and kind = 'farm') then
    insert into public.town_guide (school_id, title, kind, when_text, where_text, blurb, months) values
      (s, 'Engelke Farm and Gardens', 'farm', 'pick-your-own in season · 9 to 6 daily', '463 Garfield Rd, Troy', 'pick your own strawberries, raspberries and sweet corn, plus flowers. hayrides, pumpkins and a corn maze in the fall.', '{6,7,8,9,10}'),
      (s, 'Goold Orchards', 'farm', 'u-pick strawberries in june, apples and pumpkins in fall', 'Castleton-on-Hudson · 20 min', 'family orchard with a cider mill, bakery and farm winery. big apple festival on columbus day weekend. call ahead.', '{6,9,10}'),
      (s, 'Liberty Ridge Farm', 'farm', 'fall festival weekends', 'Schaghticoke · 20 min', 'corn maze, pumpkins and fall festival weekends just north of Troy.', '{9,10}'),
      (s, 'Indian Ladder Farms', 'farm', 'apples sept to oct, pumpkins in oct', 'Altamont · 40 min', 'pick-your-own apples and pumpkins, fresh cider donuts, farm animals, and a cidery and brewery.', '{9,10}'),
      (s, 'Stanton''s Feura Farm', 'farm', 'apples and pumpkins sept to oct', 'New Scotland · 35 min', 'u-pick apples and pumpkins, weekend hayrides, a corn maze and cider donuts.', '{9,10}'),
      (s, 'Bowman Orchards', 'farm', 'apple season · may charge per car to pick', 'Rexford · 30 min', 'popular u-pick apple orchard. they''ve charged a per-car fee for picking that comes off if you buy enough.', '{9,10}'),
      (s, 'Altamont Orchards', 'farm', 'apple season', 'Altamont · 40 min', 'u-pick apples, and a farm market on Dunnsville Rd with cider donuts and produce.', '{9,10}'),
      (s, 'Gade Farm', 'farm', 'summer through fall', 'Guilderland · 30 min', 'farm stand running since 1878: produce, cider donuts, pumpkins and mums.', '{7,8,9,10}'),
      (s, 'Kleinke''s Farm', 'farm', 'fall', 'Glenmont · 25 min', 'farm store in an 1800s dutch barn with pumpkins, cider donuts and mums.', '{9,10}');
  end if;

  -- the big u-pick farms as places students go, with what to do there
  insert into public.places (school_id, name, category, area, blurb, kind_label, tags, image_path)
  select s, v.name, 'outdoors', v.area, v.blurb, 'farm', array['outdoors', 'date', 'farm'], 'https://rallyu.app/demo/' || v.img
    from (values
      ('Engelke Farm and Gardens', 'Garfield Rd · 10 min', 'pick your own berries and corn, corn maze in the fall', 'leaves.jpg'),
      ('Goold Orchards', 'Castleton · 20 min', 'u-pick apples and strawberries, cider mill and bakery', 'tree.jpg'),
      ('Liberty Ridge Farm', 'Schaghticoke · 20 min', 'corn maze and pumpkins on fall weekends', 'sunset.jpg'),
      ('Indian Ladder Farms', 'Altamont · 40 min', 'apples, cider donuts and a cidery', 'tree.jpg')) as v(name, area, blurb, img)
   where not exists (select 1 from public.places p where p.school_id = s and lower(p.name) = lower(v.name));
  insert into public.place_acts (place_id, label, sample_up)
  select p.id, a.label, a.up from public.places p join (values
      ('Engelke Farm and Gardens', 'pick strawberries', 6), ('Engelke Farm and Gardens', 'do the corn maze', 4),
      ('Goold Orchards', 'go apple picking', 9), ('Goold Orchards', 'get cider donuts', 7),
      ('Liberty Ridge Farm', 'do the corn maze', 8), ('Liberty Ridge Farm', 'pick a pumpkin', 6),
      ('Indian Ladder Farms', 'go apple picking', 7), ('Indian Ladder Farms', 'get cider donuts', 6)) as a(place, label, up) on a.place = p.name
   where p.school_id = s
  on conflict do nothing;

  -- trusted pros: smaller local auto shops are exactly what vouches are for (samples, removed with the demo data)
  if d is not null then
    insert into public.local_pros (school_id, name, trade, area, phone, about, created_by) values
      (s, 'Hoosick Street Auto (sample)', 'auto', 'Troy', '518-555-0186', 'small family shop: brakes, inspections, honest about what can wait.', d),
      (s, 'Burgh Tire & Service (sample)', 'auto', 'Lansingburgh', '518-555-0124', 'tires, oil changes and state inspections, usually same day.', d)
    on conflict (school_id, name, trade) do nothing;
    insert into public.pro_vouches (pro_id, user_id, again, fair, job, note)
    select p.id, u.id, true, 3, 'brakes and inspection', 'told me my rotors were fine when the dealer said replace them.'
      from public.local_pros p, (select id from public.profiles where school_email like 'demo.%' and school_id = s order by school_email offset 1 limit 1) u
     where p.school_id = s and p.name = 'Hoosick Street Auto (sample)'
    on conflict do nothing;
  end if;
end $$;
