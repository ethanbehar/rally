-- Sample content for the Troy community preview, so every page has something on it: people in town hiring students,
-- local businesses with part-time shifts, and trusted pros with neighbors' vouches. All of it is made up (555 numbers,
-- invented business names) and posted by the demo accounts, so remove_demo_data() takes it away before launch.

alter table public.town_jobs drop constraint if exists town_jobs_kind_check;
alter table public.town_jobs add constraint town_jobs_kind_check check (kind in ('help', 'yard', 'moving', 'painting', 'cleaning', 'tutoring', 'childcare', 'tech', 'parttime', 'other'));
-- who's hiring: a neighbor, or a business with shifts to fill
alter table public.town_jobs add column if not exists poster_name text check (char_length(poster_name) <= 60);
alter table public.town_jobs add column if not exists business boolean not null default false;

do $$
declare s uuid; d uuid[]; j record; p uuid;
begin
  select id into s from public.schools where 'rpi.edu' = any (email_domains);
  if s is null then return; end if;
  select array_agg(id order by school_email) into d from public.profiles where school_email like 'demo.%' and school_id = s;
  if d is null or array_length(d, 1) < 4 then return; end if;
  if exists (select 1 from public.town_jobs where school_id = s and created_by = any (d)) then return; end if;

  insert into public.town_jobs (school_id, title, details, kind, pay_text, when_text, area, contact, poster_name, business, created_by, created_at) values
    (s, 'rake and bag the front and back yard', 'corner lot, lots of maple leaves. rakes and bags are in the garage.', 'yard', '$60', 'this saturday morning', 'Lansingburgh', 'message here', 'Linda M.', false, d[1], now() - interval '3 hours'),
    (s, 'help move a couch and a dresser upstairs', 'two strong people, about an hour. second floor walk-up.', 'moving', '$40 each', 'sunday afternoon', 'downtown Troy', 'message here', 'Ray T.', false, d[2], now() - interval '9 hours'),
    (s, 'algebra tutor for my 8th grader', 'twice a week after school, at our kitchen table or the library.', 'tutoring', '$25/hr', 'tue and thu, 4 to 5', 'Sycaway', 'message here', 'Dana K.', false, d[3], now() - interval '1 day'),
    (s, 'shovel the driveway and walk this winter', 'on call after snowstorms, usually before 9am. short driveway.', 'yard', '$30 a storm', 'all winter', 'Brunswick', 'message here', 'George P.', false, d[4], now() - interval '2 days'),
    (s, 'set up a new laptop and printer', 'my parents got a new laptop and can''t get the printer working.', 'tech', '$35', 'any weekday evening', 'South Troy', 'message here', 'Maria S.', false, d[1], now() - interval '2 days'),
    (s, 'paint a small bedroom', 'walls only, paint is bought. about 10x12.', 'painting', '$150', 'next weekend', 'Lansingburgh', 'message here', 'Tom & Jess', false, d[2], now() - interval '4 days'),
    (s, 'weekend barista shifts', 'saturday and sunday mornings, we''ll train you. flexible around exams.', 'parttime', '$16/hr + tips', 'weekends', 'River St', 'stop in or message here', 'Riverside Bean (sample)', true, d[3], now() - interval '5 hours'),
    (s, 'bookstore help for the holidays', 'wrapping, shelving and the register through new year''s.', 'parttime', '$15.50/hr', 'dec through jan', 'downtown Troy', 'message here', 'Third Street Books (sample)', true, d[4], now() - interval '1 day'),
    (s, 'line cook, part time', 'evenings, 2 to 3 shifts a week. kitchen experience helps but not required.', 'parttime', '$18/hr', 'evenings', 'Congress St', 'message here', 'The Hilltop Kitchen (sample)', true, d[1], now() - interval '3 days');

  for j in select * from (values
      ('Maple Ave Painting (sample)', 'painter', 'Troy and Albany', '518-555-0142', 'interior and exterior painting, small crew, does weekends.'),
      ('Northside Plumbing & Heating (sample)', 'plumber', 'Troy, Lansingburgh', '518-555-0177', 'family run, answers the phone, emergency calls.'),
      ('Dry Basement Co. (sample)', 'contractor', 'Capital Region', '518-555-0119', 'basement waterproofing and sump pumps.'),
      ('Riverbend Electric (sample)', 'electrician', 'Troy', '518-555-0163', 'panels, outlets, old-house wiring.'),
      ('Two Brothers Handyman (sample)', 'handyman', 'Troy and Watervliet', '518-555-0108', 'small jobs nobody else wants: doors, shelves, drywall patches.'),
      ('Green Thumb Lawn & Snow (sample)', 'landscaper', 'Troy, Brunswick', '518-555-0195', 'mowing in summer, plowing in winter.'),
      ('Quick Haul Movers (sample)', 'movers', 'Capital Region', '518-555-0131', 'apartment moves, same week if you call early.')
    ) as v(name, trade, area, phone, about) loop
    insert into public.local_pros (school_id, name, trade, area, phone, about, created_by) values (s, j.name, j.trade, j.area, j.phone, j.about, d[1])
      on conflict (school_id, name, trade) do nothing returning id into p;
    if p is null then continue; end if;
    insert into public.pro_vouches (pro_id, user_id, again, fair, job, note, created_at)
    select p, d[k], v.again, v.fair, v.job, v.note, now() - (k || ' days')::interval
      from (values
        (1, 'Maple Ave Painting (sample)', true, 2, 'painted our whole first floor', 'neat, on time, covered everything. would use again.'),
        (2, 'Maple Ave Painting (sample)', true, 3, 'one bedroom', 'cheapest quote we got and still did a great job.'),
        (3, 'Maple Ave Painting (sample)', true, 2, null, 'good with old plaster walls.'),
        (1, 'Northside Plumbing & Heating (sample)', true, 2, 'burst pipe in january', 'came out the same night.'),
        (4, 'Northside Plumbing & Heating (sample)', true, 2, 'new water heater', null),
        (2, 'Dry Basement Co. (sample)', true, 1, 'fixed our basement flooding', 'not cheap, but it has stayed dry for two springs.'),
        (3, 'Dry Basement Co. (sample)', false, 1, 'sump pump', 'took three weeks to show up.'),
        (4, 'Riverbend Electric (sample)', true, 2, 'rewired the kitchen', 'explained everything, passed inspection first try.'),
        (1, 'Two Brothers Handyman (sample)', true, 3, 'hung doors and fixed a railing', 'great for the little stuff.'),
        (2, 'Two Brothers Handyman (sample)', true, 3, null, 'fair price, quick.'),
        (3, 'Green Thumb Lawn & Snow (sample)', true, 2, 'plowing all winter', 'always out before 7.'),
        (4, 'Quick Haul Movers (sample)', true, 2, 'moved a 2 bedroom', 'careful with the piano.')
      ) as v(k, pro, again, fair, job, note)
     where v.pro = j.name;
  end loop;

  insert into public.town_guide (school_id, title, kind, when_text, where_text, blurb, months, created_by) values
    (s, 'Lansingburgh rec soccer', 'club', 'sunday mornings · spring and fall', 'Knickerbacker Park', 'adult pickup league, all levels, just show up.', '{4,5,6,9,10}', d[2]),
    (s, 'Uncle Sam parade', 'festival', 'september · check the date', 'downtown Troy', 'Troy''s hometown parade for Uncle Sam, who lived here.', '{9}', d[3]),
    (s, 'Sledding at Prospect Park', 'outdoors', 'after a good snow', 'Prospect Park', 'the big hill everyone in Troy sleds on.', '{12,1,2}', d[4]);
end $$;

-- demo content in the town preview goes with the demo accounts
create or replace function public.remove_demo_data() returns void
language plpgsql security definer set search_path = public as $$
declare d uuid[] := array(select id from public.profiles where school_email like 'demo.%');
begin
  delete from public.deals where created_by = any (d);
  delete from public.threads where created_by = any (d);
  delete from public.orgs where created_by = any (d);
  delete from public.landlords where created_by = any (d);
  delete from public.town_jobs where created_by = any (d);
  delete from public.local_pros where created_by = any (d);
  delete from public.town_guide where created_by = any (d);
  delete from auth.users where email like 'demo.%@rpi.edu';
end $$;
revoke execute on function public.remove_demo_data() from public, anon, authenticated;
