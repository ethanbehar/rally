-- Demo friends who aren't on campus: a few on the streets around it (one of them walking), and two far away.
-- `roam` says how the minute-by-minute demo walker treats someone: around campus, along nearby streets, or staying put.
alter table public.user_locations add column if not exists roam text not null default 'campus' check (roam in ('campus', 'streets', 'stay'));

do $$
declare r record;
begin
  for r in select * from (values
    ('riley', 'streets', '15th street',     42.73350, -73.67230),
    ('leo',   'streets', 'Peoples avenue',  42.73360, -73.67700),
    ('nina',  'stay',    'Hoosick street',  42.73890, -73.67600),
    ('omar',  'stay',    'downtown Albany', 42.65120, -73.75500),
    ('dani',  'stay',    'New York City',   40.73060, -73.98660)
  ) as v(k, roam, place, lat, lng) loop
    update public.user_locations l set roam = r.roam, lat = r.lat, lng = r.lng, place_name = r.place,
        to_lat = null, to_lng = null, to_name = null, left_at = null, arrive_at = null, updated_at = now()
      from public.profiles p where p.id = l.user_id and p.school_email = 'demo.' || r.k || '@rpi.edu';
  end loop;
end $$;

create or replace function public.demo_walk() returns void
language plpgsql security definer set search_path = public as $$
declare r record; s record; meters double precision;
begin
  update user_locations l set lat = l.to_lat, lng = l.to_lng, place_name = l.to_name,
      to_lat = null, to_lng = null, to_name = null, left_at = null, arrive_at = null, updated_at = now()
    from profiles p where p.id = l.user_id and p.school_email like 'demo.%' and l.arrive_at is not null and l.arrive_at <= now();
  for r in select l.* from user_locations l join profiles p on p.id = l.user_id
           where p.school_email like 'demo.%' and l.arrive_at is null loop
    if r.roam <> 'stay' and random() < (case when r.roam = 'streets' then 0.3 else 0.12 end) then
      if r.roam = 'streets' then
        select * into s from (values
          ('15th street', 42.73350, -73.67230), ('15th street', 42.72760, -73.67290), ('Peoples avenue', 42.73360, -73.67700),
          ('Burdett avenue', 42.73250, -73.66900), ('Hoosick street', 42.73890, -73.67600), ('Congress street', 42.72650, -73.68500),
          ('Tibbits avenue', 42.72480, -73.67150)
        ) as v(name, lat, lng) where abs(v.lat - r.lat) + abs(v.lng - r.lng) > 0.0005 order by random() limit 1;
      else
        select * into s from (values
          ('the Union', 42.7300, -73.6767), ('Folsom', 42.7293, -73.6825), ('DCC', 42.7292, -73.6790), ('Sage', 42.7308, -73.6817),
          ('the gym', 42.7289, -73.6769), ('JEC', 42.7296, -73.6802), ('the Quad', 42.7305, -73.6777), ('EMPAC', 42.7288, -73.6839),
          ('Commons', 42.7285, -73.6747), ('West Hall', 42.7318, -73.6832)
        ) as v(name, lat, lng) where v.name is distinct from r.place_name order by random() limit 1;
      end if;
      meters := sqrt(power((s.lat - r.lat) * 111000, 2) + power((s.lng - r.lng) * 81500, 2));
      update user_locations set to_lat = s.lat + (random() - 0.5) * 0.0003, to_lng = s.lng + (random() - 0.5) * 0.0004, to_name = s.name,
        place_name = null, left_at = now(), arrive_at = now() + make_interval(secs => greatest(40, meters / 1.35)), updated_at = now()
        where user_id = r.user_id;
    else
      update user_locations set updated_at = now() where user_id = r.user_id;
    end if;
  end loop;
end $$;
revoke all on function public.demo_walk() from public, anon, authenticated;
