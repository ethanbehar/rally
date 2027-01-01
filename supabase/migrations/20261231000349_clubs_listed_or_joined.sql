-- Listed is not the same as on rally (Dec 31). We list every club at a school so people can find them; a club is "on
-- rally" only once its own officers have the page. The look-around page called all of them "on rally".
--  public_club_mix gains `joined`, counted the way claimed_clubs does: a real owner, no sample clubs.
--  public_orgs gains `joined` and sends those clubs first, so they aren't lost in the alphabet.
create or replace function public.public_club_mix(short text) returns jsonb language sql stable security definer set search_path = public as $$
  with o as (select coalesce(nullif(o.category, ''), 'other') as k, not o.unclaimed and o.slug not like 'demo-%' as joined from orgs o join schools s on s.id = o.school_id
             where public.school_key(s.short_name) = public.school_key(short) and not s.hidden and o.status = 'active' and o.listed)
  select jsonb_build_object('total', (select count(*) from o), 'joined', (select count(*) from o where joined),
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]'::jsonb) from (select k, count(*) as n from o group by k) x)) $$;

drop function if exists public.public_orgs(text, int);   -- a new column means a new function
create function public.public_orgs(short text, max_rows int default 60)
returns table (id uuid, name text, tagline text, category text, kind public.org_kind, logo_path text, color text, members int, joined boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.tagline, o.category, o.kind, o.logo_path, o.color,
         (select count(*)::int from public.org_members m where m.org_id = o.id and m.status = 'active'),
         not o.unclaimed and o.slug not like 'demo-%'
  from public.orgs o join public.schools s on s.id = o.school_id
  where public.school_key(s.short_name) = public.school_key(short) and not s.hidden and o.status = 'active' and o.listed
  order by (not o.unclaimed and o.slug not like 'demo-%') desc, o.name limit least(greatest(max_rows, 1), 200)
$$;
revoke all on function public.public_orgs(text, int) from public;
grant execute on function public.public_orgs(text, int) to anon, authenticated;

-- The old way to take over a club (a short code typed on its page, no expiry) is closed: Ethan's rule since Dec 23 is that
-- a private one-time link is the only way. The box is gone from the app too.
revoke all on function public.claim_org(uuid, text), public.set_org_claim_code(uuid, text) from anon, authenticated, public;
delete from public.org_claim_codes;
