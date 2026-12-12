-- Combine things you've already listed into one "closet" listing (Dec 11): pick two or more of your own listings,
-- name the bundle, and they become one listing with everyone's photos and a line per item ("denim jacket · $25").
-- Its price is the cheapest item's ("from $8" in the app). The originals come down. A listing someone has reserved
-- can't go into a bundle (they're mid-deal on it). Doesn't count toward the 10-a-day cap: it's tidying, not adding.
create or replace function public.combine_listings(ids uuid[], title text) returns uuid
language plpgsql security definer set search_path = public as $$
declare rows public.listings[]; r public.listings; new_id uuid; lines text := ''; pics text[] := '{}';
begin
  select array_agg(l order by l.created_at) into rows from public.listings l where l.id = any(ids);
  if coalesce(array_length(rows, 1), 0) < 2 then raise exception 'pick at least two of your listings'; end if;
  foreach r in array rows loop
    if r.seller_id <> auth.uid() then raise exception 'you can only combine your own listings'; end if;
    if r.kind <> 'item' or r.status <> 'active' then raise exception 'only things still for sale can be combined'; end if;
    if r.reserved_by is not null then raise exception '"%" is reserved · clear the hold first', r.title; end if;
    lines := lines || case when lines = '' then '' else E'\n' end || r.title || ' · $' || case when r.price_cents % 100 = 0 then (r.price_cents / 100)::text else to_char(r.price_cents / 100.0, 'FM999990.00') end;
    pics := pics || r.photo_paths;
  end loop;
  perform set_config('rally.combining', '1', true);
  insert into public.listings (school_id, seller_id, kind, title, description, price_cents, category, photo_paths, location_name, lat, lng)
  values (rows[1].school_id, auth.uid(), 'item', left(coalesce(nullif(trim(title), ''), 'closet sale'), 60), left(lines, 600),
          (select min(x.price_cents) from unnest(rows) x), rows[1].category, pics[1:6], rows[1].location_name, rows[1].lat, rows[1].lng)
  returning id into new_id;
  perform set_config('rally.combining', '', true);
  delete from public.listings where id = any(ids);
  return new_id;
end $$;
revoke all on function public.combine_listings(uuid[], text) from public;
grant execute on function public.combine_listings(uuid[], text) to authenticated;

-- the daily cap lets a bundle through (it replaces listings rather than adding them)
create or replace function public.listing_daily_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rally.combining', true), '') = '1' then return new; end if;
  if (select count(*) from public.listings where seller_id = new.seller_id and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'that''s a lot of listings for one day · put the rest in one listing (a "closet sale" with a photo of each) and try again tomorrow';
  end if;
  return new;
end $$;
