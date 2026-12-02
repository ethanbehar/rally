-- Livelier public club listings: clubs running on rally carry their banner, events coming up, recent posts and
-- new members (counts only, never who). Schools say when they were added, so the clubs page can mark new ones.
create or replace function public.public_club_directory(short text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('school', jsonb_build_object('short', s.short_name, 'name', s.name, 'city', s.city),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'category', o.category, 'kind', o.kind,
        'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed, 'group', o.student_group,
        'parent', (select p.name from public.orgs p where p.id = o.parent_id),
        'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active'),
        -- a bit of life for the clubs running on rally: their banner, what's coming up, how busy they've been
        'banner_path', case when not o.unclaimed then o.page ->> 'banner_path' end,
        'events', case when not o.unclaimed then (select count(*) from public.events e where e.org_id = o.id and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours') else 0 end,
        'next_at', case when not o.unclaimed then (select min(e.starts_at) from public.events e where e.org_id = o.id and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now()) end,
        'posts', case when not o.unclaimed then (select count(*) from public.posts p where p.org_id = o.id and p.deleted_at is null and p.created_at > now() - interval '30 days') else 0 end,
        'new_members', case when not o.unclaimed then (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active' and m.joined_at > now() - interval '30 days') else 0 end,
        'is_new', o.created_at > now() - interval '30 days' and not o.unclaimed) order by lower(o.name))
      from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed
        -- a club already running on rally hides the union's listing of the same name
        and not (o.unclaimed and exists (select 1 from public.orgs x where x.school_id = s.id and x.id <> o.id and not x.unclaimed and x.status = 'active' and x.listed
                   and (lower(x.name) = lower(o.name) or public.club_name_score(x.name, o.name) >= 0.9)))), '[]'::jsonb))
  from public.schools s where lower(s.short_name) = lower(short)
$$;

create or replace function public.public_site_index() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('short', s.short_name, 'name', s.name, 'city', s.city, 'added', s.created_at,
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'about', left(o.about, 300), 'category', o.category, 'kind', o.kind, 'unclaimed', o.unclaimed) order by lower(o.name))
      from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed and o.slug not like 'demo-%'), '[]'::jsonb)) order by s.short_name), '[]'::jsonb)
  from public.schools s
$$;
