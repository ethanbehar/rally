-- An org's page can carry sections now (what we do, how to join, a note from an officer, questions, the parts of the
-- club, when it meets, contact, spaces), so the page gets more room.
create or replace function public.update_org_page(o uuid, new_tagline text, new_about text, new_page jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if pg_column_size(new_page) > 40000 then raise exception 'that page is too big. shorten a section or two'; end if;
  if jsonb_typeof(coalesce(new_page -> 'sections', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'sections', '[]'::jsonb)) > 24 then raise exception 'up to 24 sections'; end if;
  update public.orgs set tagline = nullif(left(trim(coalesce(new_tagline, '')), 40), ''), about = nullif(left(trim(coalesce(new_about, '')), 2000), ''), page = coalesce(new_page, '{}'::jsonb) where id = o;
end $$;
