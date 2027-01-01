-- The top of a club's page (its logo and what kind of club it is) is edited on the page like everything else. Its
-- officers could never change their own logo; now they can. The name stays with the rally team, so a club can't
-- quietly turn into another one; on a page nobody has claimed yet the rally team sets all three.
create or replace function public.org_top_save(o uuid, patch jsonb) returns void language plpgsql security definer set search_path = public as $$
declare adm boolean := public.is_admin() and exists (select 1 from orgs where id = o and unclaimed);
begin
  if not adm and not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  perform set_config('rally.bypass', 'on', true);
  update orgs set
    name = case when adm and char_length(btrim(coalesce(patch ->> 'name', ''))) between 2 and 60 then btrim(patch ->> 'name') else name end,
    logo_path = case when patch ? 'logo_path' then nullif(patch ->> 'logo_path', '') else logo_path end,
    category = case when patch ->> 'category' in ('interest', 'pro', 'culture', 'arts', 'tech', 'sports', 'service', 'greek', 'gov') then patch ->> 'category' else category end
  where id = o;
end $$;
revoke all on function public.org_top_save(uuid, jsonb) from public, anon;
grant execute on function public.org_top_save(uuid, jsonb) to authenticated;
