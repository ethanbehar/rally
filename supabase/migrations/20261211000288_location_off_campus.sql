-- Whether friends see you when you're off campus (Dec 11). Off by choice: while you're away from campus your spot is
-- taken off the map, and it comes back the next time you're on campus. On by default, as before.
alter table public.profiles add column if not exists share_off_campus boolean not null default true;

-- On campus: within the school's map area of its middle, or of any of its other campuses (schools.areas), with at
-- least 1.5 km of room so the edge of a big campus still counts.
create or replace function public.is_on_campus(s uuid, lat double precision, lng double precision)
returns boolean language sql stable security definer set search_path = public as $$
  with spots as (
    select sc.lat as alat, sc.lng as alng, coalesce(sc.map_span, 0.02)::float8 as span from public.schools sc where sc.id = s and sc.lat is not null
    union all
    select (a->>'lat')::float8, (a->>'lng')::float8, coalesce((a->>'span')::float8, 0.02)
    from public.schools sc, jsonb_array_elements(sc.areas) a where sc.id = s and a ? 'lat' and a ? 'lng'
  )
  select coalesce(bool_or(
    -- metres, near enough at campus scale
    sqrt(power((lat - alat) * 111000, 2) + power((lng - alng) * 111000 * cos(radians(alat)), 2)) <= greatest(1500, span * 111000 * 0.75)
  ), true)   -- a school with no location yet: everywhere counts
  from spots;
$$;
grant execute on function public.is_on_campus(uuid, double precision, double precision) to authenticated;

create or replace function public.set_my_location(lat double precision, lng double precision, place text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select location_mode, share_off_campus, school_id into p from public.profiles where id = auth.uid();
  if p.location_mode = 'off' or (not p.share_off_campus and not public.is_on_campus(p.school_id, lat, lng)) then
    delete from public.user_locations where user_id = auth.uid();
    return;
  end if;
  insert into public.user_locations (user_id, lat, lng, place_name, updated_at)
  values (auth.uid(), lat, lng, place, now())
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng,
    place_name = excluded.place_name, updated_at = now();
end $$;

-- turning it off while you're away takes you off the map now, not at your next update
create or replace function public.set_share_off_campus(on_ boolean)
returns void language plpgsql security definer set search_path = public as $$
declare p record; l record;
begin
  update public.profiles set share_off_campus = on_ where id = auth.uid() returning school_id into p;
  if not on_ then
    select * into l from public.user_locations where user_id = auth.uid();
    if found and not public.is_on_campus(p.school_id, l.lat, l.lng) then delete from public.user_locations where user_id = auth.uid(); end if;
  end if;
end $$;
grant execute on function public.set_share_off_campus(boolean) to authenticated;
