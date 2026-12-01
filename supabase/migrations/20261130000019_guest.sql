-- Guest view for prospective students and families: what's on at a school, without an account.
-- Only what's already on public posters: campus events and listed, approved orgs. No people.

create or replace function public.public_school(short text)
returns table (id uuid, name text, short_name text, city text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.short_name, s.city from public.schools s where lower(s.short_name) = lower(short)
$$;

create or replace function public.public_events(short text, max_rows int default 40)
returns table (id uuid, title text, starts_at timestamptz, location_name text, cover_path text, host_name text, host_logo text, free_note text)
language sql stable security definer set search_path = public as $$
  select ev.id, ev.title, ev.starts_at, ev.location_name, ev.cover_path, coalesce(o.name, 'a student'), o.logo_path, ev.free_note
  from public.events ev
  join public.schools s on s.id = ev.school_id
  left join public.orgs o on o.id = ev.org_id
  where lower(s.short_name) = lower(short) and ev.visibility = 'campus' and ev.status in ('scheduled', 'live')
    and (ev.publish_at is null or ev.publish_at <= now()) and ev.starts_at > now() - interval '2 hours'
  order by ev.starts_at limit least(greatest(max_rows, 1), 100)
$$;

create or replace function public.public_orgs(short text, max_rows int default 60)
returns table (id uuid, name text, tagline text, category text, kind public.org_kind, logo_path text, color text, members int)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.tagline, o.category, o.kind, o.logo_path, o.color,
         (select count(*)::int from public.org_members m where m.org_id = o.id and m.status = 'active')
  from public.orgs o join public.schools s on s.id = o.school_id
  where lower(s.short_name) = lower(short) and o.status = 'active' and o.listed
  order by o.name limit least(greatest(max_rows, 1), 200)
$$;

grant execute on function public.public_school(text), public.public_events(text, int), public.public_orgs(text, int) to anon, authenticated;
