-- The deals at RPI and on the sample campus were invented businesses. These are real: the Downtown Troy Business
-- Improvement District's Student Incentive Program (downtowntroyny.org/for-students), which names RPI, Russell Sage
-- and Hudson Valley students. They are the places' own standing student discounts ("bring a valid college id"),
-- not deals arranged with Rally, and each one says so and links to where it came from. Checked 6 dec 2026.
do $$
declare s record; src text := 'https://www.downtowntroyny.org/for-students';
begin
  for s in select id from public.schools where name in ('Rensselaer Polytechnic Institute', 'Rally University') loop
    delete from public.deals where school_id = s.id and business in ('Collar City Bagels', 'Third Street Coffee', 'Riverfront Climbing', 'Hudson Noodle Bar', 'Monument Thrift',
      'Main St. Barbers', 'Ferry St. Coffee', 'Troy Cinema', 'Collar City Cycles', 'Moe''s');
    insert into public.deals (school_id, business, title, detail, redeem, location_name, category, standing, source_url, checked_at)
    select s.id, v.business, v.title, v.detail, 'show your student id', 'downtown Troy', v.category, true, src, now()
    from (values
      ('Bard & Baker Board Game Cafe', '10% off', '10% off food and drink every day, and half off the game fee.', 'fun'),
      ('Stacks Espresso Bar', '10% off', '10% off food and drink.', 'coffee'),
      ('River Street Poké Bar', '10% off', null, 'food'),
      ('The Ruck', '15% off lunch', null, 'food'),
      ('MoJo''s Cafe and Gallery', '7.5% off', null, 'coffee'),
      ('Lo Porto Ristorante Caffe', '10% off', null, 'food'),
      ('Oh Corn! Arepas', '10% off', null, 'food'),
      ('First Choice Caribbean', 'free drink', null, 'food'),
      ('Mi Casa Market', '10% off', null, 'food'),
      ('Uncle Sam''s Good Nutrition', '25% off supplements', null, 'shopping'),
      ('Yellow Lab Vintage', '10% off', null, 'shopping'),
      ('Upstate of Mind', '15% off', null, 'shopping'),
      ('Dillon James Jewelry', '10% off', null, 'shopping'),
      ('T&J Handcrafted Soap', '10% off body products', null, 'shopping'),
      ('Weathered Wood', '10% off', null, 'shopping'),
      ('Lightexture', '15% off', null, 'shopping'),
      ('Hart-Cluett Museum', 'free entry', 'free with a valid student id.', 'fun'),
      ('Maitri Yoga', '10% off', 'use the code STUDENT10.', 'services'),
      ('RiverFlow Studios', '20% off group classes', null, 'services'),
      ('Troy Dance Factory', '10% off', null, 'services'),
      ('Vibe Beauty Collective', '15% off', null, 'services'),
      ('Bloom Ink', '10% off first service', null, 'services'),
      ('Collectiveffort', 'half off studio rental', 'for RPI students.', 'services')
    ) as v(business, title, detail, category)
    where not exists (select 1 from public.deals d where d.school_id = s.id and d.business = v.business);
  end loop;
end $$;
