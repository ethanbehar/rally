-- Org pages are built from blocks now (photos, the team, numbers, a timeline, quotes, partners, buttons, how to join,
-- a video, upcoming events…), can be split into up to 6 sub-pages, and can carry a few banner pictures and a background.
-- So a page is allowed to be bigger, with more blocks, and the shape is checked here.
create or replace function public.update_org_page(o uuid, new_tagline text, new_about text, new_page jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare s jsonb; kinds text[] := array['text','note','faq','list','meetings','contact','spaces','photos','stats','team','quotes','timeline','buttons','events','video','sponsors','join'];
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  new_page := coalesce(new_page, '{}'::jsonb);
  if pg_column_size(new_page) > 150000 then raise exception 'that page is too big. shorten a block or two'; end if;
  if jsonb_typeof(coalesce(new_page -> 'sections', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'sections', '[]'::jsonb)) > 40 then raise exception 'up to 40 blocks'; end if;
  if jsonb_typeof(coalesce(new_page -> 'tabs', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'tabs', '[]'::jsonb)) > 6 then raise exception 'up to 6 pages'; end if;
  if jsonb_typeof(coalesce(new_page -> 'banners', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'banners', '[]'::jsonb)) > 5 then raise exception 'up to 6 banner pictures'; end if;
  for s in select * from jsonb_array_elements(coalesce(new_page -> 'sections', '[]'::jsonb)) loop
    if not (s ->> 'kind') = any (kinds) then raise exception 'unknown block'; end if;
    if jsonb_array_length(coalesce(s -> 'items', '[]'::jsonb)) > 30 then raise exception 'up to 30 rows in a block'; end if;
  end loop;
  update public.orgs set tagline = nullif(left(trim(coalesce(new_tagline, '')), 40), ''), about = nullif(left(trim(coalesce(new_about, '')), 2000), ''), page = new_page where id = o;
end $$;
