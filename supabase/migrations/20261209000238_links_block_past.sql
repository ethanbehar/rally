-- Quick links stop being a fixed stack above a club's page and become an ordinary "links" block (kind buttons) that
-- clubs can move anywhere. Every page's links move into a block at the top of its home page.
-- Also: update_org_page now knows the newer kinds (hours, socials, countdown were missing, so pages using them could
-- not be saved) and the new "past events" block, and only one of each single-use block can be on a page.
create or replace function public.update_org_page(o uuid, new_tagline text, new_about text, new_page jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare s jsonb;
  kinds text[] := array['text','note','faq','list','meetings','contact','spaces','photos','stats','team','quotes','timeline','buttons','events','video','sponsors','join','pages','trips','plans','hours','socials','countdown','past'];
  once text[] := array['join','plans','socials','stats','events','hours','countdown','past'];
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  new_page := coalesce(new_page, '{}'::jsonb) - 'links';
  if pg_column_size(new_page) > 300000 then raise exception 'that page is too big. shorten a block or two'; end if;
  if jsonb_typeof(coalesce(new_page -> 'sections', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'sections', '[]'::jsonb)) > 80 then raise exception 'up to 80 blocks'; end if;
  if jsonb_typeof(coalesce(new_page -> 'tabs', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'tabs', '[]'::jsonb)) > 36 then raise exception 'too many pages'; end if;
  if (select count(*) from jsonb_array_elements(coalesce(new_page -> 'tabs', '[]'::jsonb)) t where not coalesce((t ->> 'inner')::boolean, false)) > 6 then raise exception 'up to 6 pages in the top bar'; end if;
  if jsonb_typeof(coalesce(new_page -> 'banners', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'banners', '[]'::jsonb)) > 5 then raise exception 'up to 6 banner pictures'; end if;
  for s in select * from jsonb_array_elements(coalesce(new_page -> 'sections', '[]'::jsonb)) loop
    if not (s ->> 'kind') = any (kinds) then raise exception 'unknown block'; end if;
    if jsonb_array_length(coalesce(s -> 'items', '[]'::jsonb)) > 30 then raise exception 'up to 30 rows in a block'; end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(coalesce(new_page -> 'sections', '[]'::jsonb)) x
              where (x ->> 'kind') = any (once) group by x ->> 'kind', coalesce(x ->> 'tab', '') having count(*) > 1)
    then raise exception 'that block can only be on a page once'; end if;
  update public.orgs set tagline = nullif(left(trim(coalesce(new_tagline, '')), 40), ''), about = nullif(left(trim(coalesce(new_about, '')), 2000), ''), page = new_page where id = o;
end $$;

-- The showcase club's old links block (e14) said the same things as its quick links, so it goes.
update public.orgs set page = jsonb_set(page, '{sections}', coalesce((select jsonb_agg(x) from jsonb_array_elements(page -> 'sections') x where x ->> 'id' <> 'e14'), '[]'::jsonb))
 where name = 'Entrepreneurship Society' and school_id in (select id from public.schools where hidden and name = 'Rally University')
   and page ? 'links' and jsonb_typeof(page -> 'sections') = 'array';

-- Quick links → a links block first on the home page.
update public.orgs set page = (page - 'links') || jsonb_build_object('sections',
    jsonb_build_array(jsonb_build_object('id', 'quick', 'kind', 'buttons', 'title', '',
      'items', (select coalesce(jsonb_agg(jsonb_build_object('a', l ->> 'label', 'b', l ->> 'url')), '[]'::jsonb)
                  from jsonb_array_elements(page -> 'links') l where coalesce(l ->> 'url', '') <> '')))
    || case when jsonb_typeof(page -> 'sections') = 'array' then page -> 'sections' else '[]'::jsonb end)
 where jsonb_typeof(page -> 'links') = 'array' and jsonb_array_length(page -> 'links') > 0;
update public.orgs set page = page - 'links' where page ? 'links';

-- The showcase club shows off the past events block, right after its upcoming events.
do $$
declare demo uuid; o record; i int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  for o in select id, page from public.orgs where school_id = demo and name = 'Entrepreneurship Society' and jsonb_typeof(page -> 'sections') = 'array' loop
    if exists (select 1 from jsonb_array_elements(o.page -> 'sections') x where x ->> 'kind' = 'past') then continue; end if;
    select n into i from jsonb_array_elements(o.page -> 'sections') with ordinality t(x, n) where x ->> 'id' = 'e4';
    update public.orgs set page = jsonb_set(page, '{sections}', jsonb_insert(page -> 'sections', array[coalesce(i, jsonb_array_length(page -> 'sections'))::text]::text[],
      jsonb_build_object('id', 'epast', 'kind', 'past', 'title', 'what we''ve done'), false)) where id = o.id;
  end loop;
end $$;
