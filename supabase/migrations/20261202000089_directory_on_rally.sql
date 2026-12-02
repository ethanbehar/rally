-- Clubs running on Rally (the sample clubs included, until the demo comes out) show in the public directory and
-- come first; a Union listing with the same name as one of them is hidden so the club isn't there twice.
create or replace function public.public_club_directory(short text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('school', jsonb_build_object('short', s.short_name, 'name', s.name, 'city', s.city),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'category', o.category, 'kind', o.kind,
        'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed, 'group', o.student_group,
        'parent', (select p.name from public.orgs p where p.id = o.parent_id),
        'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active')) order by lower(o.name))
      from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed
        -- a club already running on rally hides the union's listing of the same name
        and not (o.unclaimed and exists (select 1 from public.orgs x where x.school_id = s.id and x.id <> o.id and not x.unclaimed and x.status = 'active' and x.listed
                   and (lower(x.name) = lower(o.name) or public.club_name_score(x.name, o.name) >= 0.9)))), '[]'::jsonb))
  from public.schools s where lower(s.short_name) = lower(short)
$$;

create or replace function public.public_club(short text, club text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'about', o.about, 'category', o.category, 'kind', o.kind,
    'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed, 'source_url', o.source_url, 'page', coalesce(o.page, '{}'::jsonb), 'group', o.student_group,
    'school', s.short_name, 'school_name', s.name, 'city', s.city,
    'parent', (select jsonb_build_object('slug', p.slug, 'name', p.name) from public.orgs p where p.id = o.parent_id and p.listed),
    'committees', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name, 'tagline', c.tagline) order by c.name) from public.orgs c where c.parent_id = o.id and c.status = 'active' and c.listed), '[]'::jsonb),
    'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active'),
    'events', '[]'::jsonb,
    'events_count', (select count(*) from public.events e
              where e.org_id in (select public.org_ids_in_family(o.id)) and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
               and (e.publish_at is null or e.publish_at <= now())))
  from public.orgs o join public.schools s on s.id = o.school_id
  where lower(s.short_name) = lower(short) and o.slug = lower(club) and o.status = 'active' and o.listed
$$;
