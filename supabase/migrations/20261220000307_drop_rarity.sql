-- The daily drop rewards the answer nobody else gave: once you've answered, how many people at your school said the
-- same thing (spelling and punctuation aside) and how many answered at all. Only counts; never who.
create or replace function public.drop_rarity(d date) returns jsonb
language sql stable security definer set search_path = public as $$
  with mine as (
    select regexp_replace(lower(trim(a.body)), '[^a-z0-9 ]', '', 'g') as k
      from public.drop_answers a where a.day = d and a.user_id = auth.uid()),
  everyone as (
    select regexp_replace(lower(trim(a.body)), '[^a-z0-9 ]', '', 'g') as k
      from public.drop_answers a join public.profiles p on p.id = a.user_id
     where a.day = d and p.school_id = public.my_school() and not public.is_suspended(a.user_id))
  select case when exists (select 1 from mine) then jsonb_build_object(
    'total', (select count(*) from everyone),
    'same', (select count(*) from everyone e, mine m where e.k = m.k)) end
$$;
revoke all on function public.drop_rarity(date) from public, anon;
grant execute on function public.drop_rarity(date) to authenticated, service_role;
