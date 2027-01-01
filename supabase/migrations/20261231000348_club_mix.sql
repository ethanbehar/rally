-- The look-around page counted the clubs it was sent, and it's sent 60 at most, so both campuses said "60 clubs to join"
-- (RPI has 199, NYU 762). The real count and the mix of categories come from here; the page then loads only the few it shows.
create or replace function public.public_club_mix(short text) returns jsonb language sql stable security definer set search_path = public as $$
  with o as (select coalesce(nullif(o.category, ''), 'other') as k from orgs o join schools s on s.id = o.school_id
             where public.school_key(s.short_name) = public.school_key(short) and o.status = 'active' and o.listed)
  select jsonb_build_object('total', (select count(*) from o),
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]'::jsonb) from (select k, count(*) as n from o group by k) x)) $$;
revoke all on function public.public_club_mix(text) from public;
grant execute on function public.public_club_mix(text) to anon, authenticated;
