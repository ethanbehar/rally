-- A public event page never shows a student's full name: events a student hosts on their own say "a student".
create or replace function public.public_event(e uuid)
returns table (id uuid, title text, description text, starts_at timestamptz, ends_at timestamptz,
               location_name text, cover_path text, host_name text, host_logo text, school text, going_count int)
language sql stable security definer set search_path = public as $$
  select ev.id, ev.title, ev.description, ev.starts_at, ev.ends_at, ev.location_name, ev.cover_path,
         coalesce(o.name, 'a student'), o.logo_path, s.short_name,
         (select count(*)::int from public.event_rsvps r where r.event_id = ev.id and r.status = 'going')
  from public.events ev
  join public.schools s on s.id = ev.school_id
  left join public.orgs o on o.id = ev.org_id
  where ev.id = e and ev.visibility = 'campus' and ev.status in ('scheduled', 'live')
    and (ev.publish_at is null or ev.publish_at <= now())
$$;
grant execute on function public.public_event(uuid) to anon, authenticated;
