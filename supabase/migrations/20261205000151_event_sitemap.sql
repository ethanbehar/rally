-- Search engines: a machine-readable list of upcoming events' own pages, so each event can show up when someone
-- searches its name. It's only for crawlers (sitemap-events.xml); there's still no page on the site that lists events.
create or replace function public.public_event_sitemap() returns table (k text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select coalesce(ev.share_code, ev.id::text), greatest(ev.updated_at, ev.created_at)
    from public.events ev join public.schools s on s.id = ev.school_id
   where not coalesce(s.hidden, false) and ev.visibility = 'campus' and ev.status in ('scheduled', 'live')
     and (ev.publish_at is null or ev.publish_at <= now())
     and ev.starts_at between now() - interval '1 day' and now() + interval '90 days'
   order by ev.starts_at limit 5000
$$;
grant execute on function public.public_event_sitemap() to anon, authenticated;
