-- People on the map can be on their way somewhere: where they're headed and when they'll get there.
-- The app draws them moving along that line. Real phones don't use this yet; the demo friends do, so the map
-- has life on it before the school fills in.
alter table public.user_locations add column if not exists to_lat double precision;
alter table public.user_locations add column if not exists to_lng double precision;
alter table public.user_locations add column if not exists to_name text;
alter table public.user_locations add column if not exists left_at timestamptz;
alter table public.user_locations add column if not exists arrive_at timestamptz;

-- Once a minute: demo friends who have arrived settle in; some of the ones sitting still get up and walk
-- to another spot on campus at walking pace. Only accounts made by the demo data are touched.
create or replace function public.demo_walk() returns void
language plpgsql security definer set search_path = public as $$
declare r record; s record; meters double precision;
begin
  -- arrivals
  update user_locations l set lat = l.to_lat, lng = l.to_lng, place_name = l.to_name,
      to_lat = null, to_lng = null, to_name = null, left_at = null, arrive_at = null, updated_at = now()
    from profiles p where p.id = l.user_id and p.school_email like 'demo.%' and l.arrive_at is not null and l.arrive_at <= now();
  -- still here: keep them fresh, and now and then head somewhere new
  for r in select l.* from user_locations l join profiles p on p.id = l.user_id
           where p.school_email like 'demo.%' and l.arrive_at is null loop
    if random() < 0.22 then
      select * into s from (values
        ('the Union', 42.7300, -73.6767), ('Folsom', 42.7293, -73.6825), ('DCC', 42.7292, -73.6790), ('Sage', 42.7308, -73.6817),
        ('the gym', 42.7289, -73.6769), ('JEC', 42.7296, -73.6802), ('the Quad', 42.7305, -73.6777), ('EMPAC', 42.7288, -73.6839),
        ('Commons', 42.7285, -73.6747), ('West Hall', 42.7318, -73.6832)
      ) as v(name, lat, lng) where v.name is distinct from r.place_name order by random() limit 1;
      meters := sqrt(power((s.lat - r.lat) * 111000, 2) + power((s.lng - r.lng) * 81500, 2));
      update user_locations set to_lat = s.lat + (random() - 0.5) * 0.00016, to_lng = s.lng + (random() - 0.5) * 0.0002, to_name = s.name,
        place_name = null, left_at = now(), arrive_at = now() + make_interval(secs => greatest(40, meters / 1.35)), updated_at = now()
        where user_id = r.user_id;
    else
      update user_locations set updated_at = now() where user_id = r.user_id;
    end if;
  end loop;
end $$;
revoke all on function public.demo_walk() from public, anon, authenticated;

-- one more friend out, so there are six on the map
insert into public.user_locations (user_id, lat, lng, place_name)
  select id, 42.7305, -73.6777, 'the Quad' from public.profiles where school_email like 'demo.devin%'
  on conflict (user_id) do nothing;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('rally-demo-walk', '* * * * *', 'select public.demo_walk()');
  end if;
exception when others then
  raise notice 'pg_cron not available; demo friends will stay put';
end $$;
