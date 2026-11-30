-- Public share pages on the website (rally link previews). Signed-out visitors see
-- only what's on the poster: title, time, place, host, cover. Nothing about who's going.
create or replace function public.public_event(e uuid)
returns table (id uuid, title text, description text, starts_at timestamptz, ends_at timestamptz,
               location_name text, cover_path text, host_name text, host_logo text, school text, going_count int)
language sql stable security definer set search_path = public as $$
  select ev.id, ev.title, ev.description, ev.starts_at, ev.ends_at, ev.location_name, ev.cover_path,
         coalesce(o.name, p.full_name), o.logo_path, s.short_name,
         (select count(*)::int from public.event_rsvps r where r.event_id = ev.id and r.status = 'going')
  from public.events ev
  join public.schools s on s.id = ev.school_id
  left join public.orgs o on o.id = ev.org_id
  left join public.profiles p on p.id = ev.host_user_id
  where ev.id = e and ev.visibility = 'campus' and ev.status in ('scheduled', 'live')
    and (ev.publish_at is null or ev.publish_at <= now())
$$;
grant execute on function public.public_event(uuid) to anon, authenticated;

-- Feed: one call returns the home feed for the signed-in student, newest first.
create or replace view public.feed_items with (security_invoker = true) as
  select 'event'::text as item_type, e.id, e.created_at, e.org_id, coalesce(e.host_user_id, e.created_by) as author_id
    from public.events e where e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
  union all
  select 'post', p.id, p.created_at, p.org_id, p.author_id from public.posts p where p.deleted_at is null
  union all
  select 'task', t.id, t.created_at, null, t.poster_id from public.tasks t where t.status = 'open'
  union all
  select 'update', u.id, u.created_at, e.org_id, u.created_by
    from public.event_updates u join public.events e on e.id = u.event_id
   where exists (select 1 from public.event_rsvps r where r.event_id = e.id and r.user_id = auth.uid() and r.status in ('saved', 'going'));
grant select on public.feed_items to authenticated;
