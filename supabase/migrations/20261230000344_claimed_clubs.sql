-- "N clubs at RPI are already on rally" for the claim page and the early screen (Dec 29): the clubs at a school whose
-- page has a real owner. Pages the rally team made that nobody has claimed yet don't count, and neither do sample
-- ones, so the number is never padded. Public: the clubs directory already shows these.
create or replace function public.claimed_clubs(school uuid, skip uuid default null) returns jsonb language sql stable security definer set search_path = public as $$
  with c as (
    select o.id, o.name, o.logo_path, o.color, coalesce(o.claimed_at, o.created_at) as at
    from public.orgs o
    where o.school_id = school and o.status = 'active' and o.listed and not o.unclaimed and o.slug not like 'demo-%'
      and (skip is null or o.id <> skip))
  select jsonb_build_object('count', (select count(*) from c),
    'clubs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'logo_path', x.logo_path, 'color', x.color) order by x.at desc), '[]'::jsonb)
              from (select * from c order by at desc limit 8) x)) $$;
revoke all on function public.claimed_clubs(uuid, uuid) from public;
grant execute on function public.claimed_clubs(uuid, uuid) to anon, authenticated;
