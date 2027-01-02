-- Officers can fill a club page's team from people's rally accounts. Whoever is added gets one note when the page goes live.
CREATE OR REPLACE FUNCTION public.update_org_page(o uuid, new_tagline text, new_about text, new_page jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s jsonb;
  kinds text[] := array['ticker','stickers','now','text','note','faq','list','meetings','contact','spaces','photos','stats','team','quotes','timeline','buttons','events','video','sponsors','join','pages','trips','plans','hours','socials','countdown','past','apply','goal','subteams','official'];
  once text[] := array['now','join','plans','socials','stats','events','hours','countdown','past','apply','goal','subteams','official'];
begin
  if not public.is_org_officer(o) then
    -- a page nobody runs yet is the rally team's to fill in
    if not (public.is_admin() and exists (select 1 from public.orgs where id = o and unclaimed)) then raise exception 'officers only'; end if;
    perform set_config('rally.bypass', 'on', true);
  end if;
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
  -- a club's page is public: anyone newly put on it from their rally account is told, once it's live
  insert into notifications (user_id, kind, title, body, link)
    select distinct p.id, 'org', 'you''re on ' || g.name || '''s page', 'they added you to their team. tap to see it, and tell them if anything should change.', '/org/' || g.id
      from orgs g, jsonb_array_elements(coalesce(new_page -> 'sections', '[]'::jsonb)) x, jsonb_array_elements(case when jsonb_typeof(x -> 'items') = 'array' then x -> 'items' else '[]'::jsonb end) i, profiles p
     where g.id = o and x ->> 'kind' = 'team' and p.id::text = i ->> 'uid' and p.school_id = g.school_id and p.deleted_at is null and p.id is distinct from auth.uid()
       and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(g.page -> 'sections') = 'array' then g.page -> 'sections' else '[]'::jsonb end) x2, jsonb_array_elements(case when jsonb_typeof(x2 -> 'items') = 'array' then x2 -> 'items' else '[]'::jsonb end) i2 where i2 ->> 'uid' = p.id::text);
  update public.orgs set tagline = nullif(left(trim(coalesce(new_tagline, '')), 40), ''), about = nullif(left(trim(coalesce(new_about, '')), 2000), ''), page = new_page where id = o;
end $function$
;
