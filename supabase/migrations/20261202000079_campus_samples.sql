-- Fill the campus tiles that were still empty: photos on every place around town, a few sample sublets and
-- landlord reviews for housing, and a cover on the demo events that never got one.

-- places: a photo for each, picked by what kind of place it is (only where nobody added a real one)
update public.places p set image_path = 'https://rallyu.app/demo/' || (case
    when p.category = 'food'     then (array['cheesecake.jpg','peoples.jpg','street.jpg'])[1 + abs(hashtext(p.name)) % 3]
    when p.category = 'coffee'   then (array['peoples.jpg','street.jpg','cheesecake.jpg'])[1 + abs(hashtext(p.name)) % 3]
    when p.category = 'night'    then (array['concert.jpg','costume.jpg'])[1 + abs(hashtext(p.name)) % 2]
    when p.category = 'outdoors' then (array['river.jpg','tree.jpg','sunset.jpg','leaves.jpg'])[1 + abs(hashtext(p.name)) % 4]
    else 'street.jpg' end)
 where p.image_path is null;

-- demo events without a cover get one
update public.events e set cover_path = 'https://rallyu.app/demo/' || (array['jump.jpg','peoples.jpg','sunset.jpg','tree.jpg','river.jpg'])[1 + abs(hashtext(e.title)) % 5]
 where e.cover_path is null and e.created_by in (select id from public.profiles where school_email like 'demo.%');

-- housing samples
do $$
declare sch uuid; ppl uuid[]; l uuid;
begin
  select id into sch from public.schools where short_name = 'RPI';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%';
  if sch is null or coalesce(cardinality(ppl), 0) < 10 then return; end if;
  if not exists (select 1 from public.listings where seller_id = any (ppl) and kind = 'sublet') then
    insert into public.listings (school_id, seller_id, kind, title, description, price_cents, category, photo_paths, location_name, available_from, available_to) values
      (sch, ppl[3], 'sublet', 'Room on 15th St, spring semester', 'Furnished room in a 4 bed, 2 min walk to campus. Utilities included, washer in the basement.', 72500, 'room', array['https://rallyu.app/demo/street.jpg'], '15th St', '2027-01-10', '2027-05-20'),
      (sch, ppl[7], 'sublet', 'Summer sublet near the Approach', 'Big room, own bathroom, porch. Two chill roommates who are around all summer.', 60000, 'room', array['https://rallyu.app/demo/tree.jpg'], 'College Ave', '2027-05-25', '2027-08-15'),
      (sch, ppl[11], 'sublet', '2 bed apartment downtown', 'Whole apartment on River St, take it with a friend. Bus to campus outside the door.', 140000, 'apartment', array['https://rallyu.app/demo/river.jpg'], 'Downtown Troy', '2027-01-05', '2027-05-31'),
      (sch, ppl[15], 'sublet', 'Room in a house on Sage Ave', 'Quiet house, big kitchen, parking spot included.', 68000, 'room', array['https://rallyu.app/demo/leaves.jpg'], 'Sage Ave', '2027-01-15', '2027-05-15');
  end if;
  if not exists (select 1 from public.landlords where school_id = sch and lower(name) = 'hilltop properties') then
    insert into public.landlords (school_id, name, area, created_by) values (sch, 'Hilltop Properties', '15th St', ppl[2]) returning id into l;
    insert into public.landlord_reviews (landlord_id, author_id, stars, body) values
      (l, ppl[2], 4, 'Fixes things within a day or two. Heat was fine all winter.'), (l, ppl[5], 5, 'Got my whole deposit back. Would rent again.'), (l, ppl[9], 3, 'Fine, but the walls are thin.');
    insert into public.landlords (school_id, name, area, created_by) values (sch, 'Collar City Rentals', 'Downtown Troy', ppl[4]) returning id into l;
    insert into public.landlord_reviews (landlord_id, author_id, stars, body) values
      (l, ppl[4], 2, 'Slow to answer. Took three weeks to fix the sink.'), (l, ppl[12], 3, 'Nice apartments, hard to reach the office.');
    insert into public.landlords (school_id, name, area, created_by) values (sch, 'Approach Apartments', 'College Ave', ppl[6]) returning id into l;
    insert into public.landlord_reviews (landlord_id, author_id, stars, body) values
      (l, ppl[6], 5, 'Best place I lived at RPI. Laundry in the building.'), (l, ppl[10], 4, 'Pricey but worth it, 3 min to campus.');
  end if;
end $$;

-- taking the demo out takes the sample landlords with it
create or replace function public.remove_demo_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.deals where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.threads where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.orgs where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.landlords where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from auth.users where email like 'demo.%@rpi.edu';
end $$;
revoke execute on function public.remove_demo_data() from public, anon, authenticated;
