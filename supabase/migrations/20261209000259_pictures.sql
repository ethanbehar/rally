-- Pictures for deals, places and housing, so those pages show real places and people, not lists of words.
--   deals.image_path: the place or the food (the team adds it with the deal)
--   housing_places.photo_path: the building, from whoever adds it (their own upload)
alter table public.deals add column if not exists image_path text check (image_path is null or char_length(image_path) <= 300);
alter table public.housing_places add column if not exists photo_path text check (photo_path is null or char_length(photo_path) <= 300);

create or replace function public.housing_places_list(sort text default 'top', q text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by
           case when sort = 'cheap' then coalesce((x -> 'stats' ->> 'rent_lo')::int, 999999999) end,
           case when sort = 'reviewed' then (x -> 'stats' ->> 'n')::int end desc,
           case when sort = 'top' then coalesce((x -> 'stats' ->> 'overall')::numeric, 0) end desc,
           x ->> 'address'), '[]'::jsonb)
  from (
    select jsonb_build_object('id', hp.id, 'photo', hp.photo_path, 'address', hp.address, 'name', hp.name, 'area', hp.area, 'kind', hp.kind, 'lat', hp.lat, 'lng', hp.lng,
             'landlord', case when l.id is not null then jsonb_build_object('id', l.id, 'name', l.name) end,
             'stats', public.place_stats(hp.id),
             'sublets', (select count(*) from listings li where li.kind = 'sublet' and li.status = 'active' and li.school_id = hp.school_id
                          and li.location_name is not null and lower(li.location_name) like '%' || lower(hp.address) || '%')) x
      from housing_places hp left join landlords l on l.id = hp.landlord_id
     where hp.school_id = public.my_school()
       and (q is null or trim(q) = '' or hp.address ilike '%' || q || '%' or hp.name ilike '%' || q || '%' or hp.area ilike '%' || q || '%' or l.name ilike '%' || q || '%')) y(x)
$$;

create or replace function public.housing_place(p uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', hp.id, 'photo', hp.photo_path, 'address', hp.address, 'name', hp.name, 'area', hp.area, 'kind', hp.kind, 'lat', hp.lat, 'lng', hp.lng,
    'landlord', case when l.id is not null then jsonb_build_object('id', l.id, 'name', l.name, 'phone', l.phone, 'site', l.site, 'stats', public.landlord_stats(l.id)) end,
    'stats', public.place_stats(hp.id),
    'reviews', coalesce((select jsonb_agg(public.review_json(r) order by r.updated_at desc) from place_reviews r where r.place_id = hp.id
                          and not public.is_blocked_between(auth.uid(), r.author_id)), '[]'::jsonb),
    'sublets', coalesce((select jsonb_agg(jsonb_build_object('id', li.id, 'title', li.title, 'price_cents', li.price_cents)) from listings li
                          where li.kind = 'sublet' and li.status = 'active' and li.school_id = hp.school_id and li.location_name is not null
                            and lower(li.location_name) like '%' || lower(hp.address) || '%'), '[]'::jsonb))
  from housing_places hp left join landlords l on l.id = hp.landlord_id
  where hp.id = p and hp.school_id = public.my_school()
$$;

create or replace function public.housing_landlord(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', ll.id, 'name', ll.name, 'area', ll.area, 'phone', ll.phone, 'site', ll.site, 'stats', public.landlord_stats(ll.id),
    'places', coalesce((select jsonb_agg(jsonb_build_object('id', hp.id, 'photo', hp.photo_path, 'address', hp.address, 'name', hp.name, 'area', hp.area, 'stats', public.place_stats(hp.id)) order by hp.address)
                         from housing_places hp where hp.landlord_id = ll.id), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(public.review_json(r) || jsonb_build_object('place', hp.address) order by r.updated_at desc)
                          from place_reviews r join housing_places hp on hp.id = r.place_id where hp.landlord_id = ll.id
                           and not public.is_blocked_between(auth.uid(), r.author_id)), '[]'::jsonb),
    'older', coalesce((select jsonb_agg(jsonb_build_object('stars', o.stars, 'body', o.body, 'at', o.created_at) order by o.created_at desc)
                        from landlord_reviews o where o.landlord_id = ll.id and o.body is not null), '[]'::jsonb))
  from landlords ll where ll.id = l and ll.school_id = public.my_school()
$$;

drop function if exists public.housing_add_place(text, text, text, text, uuid, text, double precision, double precision);
create or replace function public.housing_add_place(address_ text, name_ text default null, area_ text default null, kind_ text default 'apartment',
                                                    landlord_ uuid default null, landlord_name text default null, lat_ double precision default null, lng_ double precision default null, photo_ text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare id_ uuid; ll uuid := landlord_;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from housing_places where created_by = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'that''s a lot for one day. try again tomorrow'; end if;
  select id into id_ from housing_places where school_id = public.my_school() and lower(address) = lower(trim(address_));
  if id_ is not null then return id_; end if;   -- already here: open that one
  if ll is null and nullif(trim(landlord_name), '') is not null then
    select id into ll from landlords where school_id = public.my_school() and lower(name) = lower(trim(landlord_name));
    if ll is null then insert into landlords (name) values (trim(landlord_name)) returning id into ll; end if;
  end if;
  insert into housing_places (address, name, area, kind, landlord_id, lat, lng, photo_path)
  values (trim(address_), nullif(trim(name_), ''), nullif(trim(area_), ''), coalesce(kind_, 'apartment'), ll, lat_, lng_,
          case when photo_ is not null and split_part(photo_, '/', 1) = auth.uid()::text then photo_ end) returning id into id_;
  return id_;
end $$;
revoke all on function public.housing_add_place(text, text, text, text, uuid, text, double precision, double precision, text) from anon, public;
grant execute on function public.housing_add_place(text, text, text, text, uuid, text, double precision, double precision, text) to authenticated;

-- the sample campus, with pictures
do $$
declare demo uuid; base text := 'https://rallyu.app/demo/'; i int := 0; r record;
  dimg text[] := array['cheesecake.jpg', 'ev/coffee.jpg', 'ev/pancakes.jpg', 'ev/bbq2.jpg', 'ev/pie2.jpg'];
  himg text[] := array['street.jpg', 'tree.jpg', 'leaves.jpg', 'river.jpg', 'sunset.jpg', 'pumpkin.jpg', 'peoples.jpg', 'jump.jpg'];
  simg text[] := array['ev/photog.jpg', 'ev/hack2.jpg', 'ev/conf.jpg', 'ev/gear.jpg', 'ev/mic2.jpg'];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  perform set_config('rally.bypass', 'on', true);
  for r in select id from public.deals where school_id = demo and image_path is null order by created_at loop
    i := i + 1; update public.deals set image_path = base || dimg[1 + (i - 1) % cardinality(dimg)] where id = r.id;
  end loop;
  i := 0;
  for r in select id from public.housing_places where school_id = demo and photo_path is null order by address loop
    i := i + 1; update public.housing_places set photo_path = base || himg[1 + (i - 1) % cardinality(himg)] where id = r.id;
  end loop;
  i := 0;
  for r in select id from public.services where school_id = demo and coalesce(cardinality(photo_paths), 0) = 0 order by created_at loop
    i := i + 1; update public.services set photo_paths = array[base || simg[1 + (i - 1) % cardinality(simg)]] where id = r.id;
  end loop;
end $$;
