-- What link-in-bio tools give a club, for rally club pages: how many people looked at the page (in the app and on the
-- website) and which of its buttons and links they tapped, for officers. The website can't sign anyone in, so taps and
-- views there are logged through these two functions (no person, just the club, what was tapped and where from).
create or replace function public.log_org_view_web(o uuid, ref text default null) returns void
language sql security definer set search_path = public as $$
  insert into analytics_events (user_id, school_id, name, props, platform)
  select auth.uid(), og.school_id, 'org_web_view', jsonb_build_object('org', og.id, 'ref', left(coalesce(ref, ''), 40)), 'web'
    from orgs og where og.id = o and og.status = 'active';
$$;
create or replace function public.log_org_click(o uuid, label text, src text default 'app') returns void
language sql security definer set search_path = public as $$
  insert into analytics_events (user_id, school_id, name, props, platform)
  select auth.uid(), og.school_id, 'org_click', jsonb_build_object('org', og.id, 'label', left(coalesce(label, ''), 60)), case when src = 'web' then 'web' else 'app' end
    from orgs og where og.id = o and og.status = 'active' and coalesce(label, '') <> '';
$$;
revoke all on function public.log_org_view_web(uuid, text), public.log_org_click(uuid, text, text) from public;
grant execute on function public.log_org_view_web(uuid, text), public.log_org_click(uuid, text, text) to anon, authenticated;

/** For officers: the last 30 days of the page, against the 30 before. */
create or replace function public.org_page_stats(o uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k text := o::text;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return jsonb_build_object(
    'app_views', (select count(*) from analytics_events where at > now() - interval '30 days' and ((name = 'org_view' and props ->> 'org' = k) or (name = 'item' and props ->> 'item' = 'org:' || k and props ->> 'act' = 'open'))),
    'web_views', (select count(*) from analytics_events where at > now() - interval '30 days' and name = 'org_web_view' and props ->> 'org' = k),
    'prev_views', (select count(*) from analytics_events where at between now() - interval '60 days' and now() - interval '30 days' and ((name in ('org_view', 'org_web_view') and props ->> 'org' = k) or (name = 'item' and props ->> 'item' = 'org:' || k and props ->> 'act' = 'open'))),
    'people', (select count(distinct user_id) from analytics_events where at > now() - interval '30 days' and user_id is not null and ((name in ('org_view', 'org_web_view') and props ->> 'org' = k) or (name = 'item' and props ->> 'item' = 'org:' || k))),
    'clicks', (select coalesce(jsonb_agg(jsonb_build_object('label', l, 'n', n, 'web', w) order by n desc), '[]'::jsonb) from (
                 select props ->> 'label' l, count(*) n, count(*) filter (where platform = 'web') w from analytics_events
                  where at > now() - interval '30 days' and name = 'org_click' and props ->> 'org' = k group by 1 order by 2 desc limit 10) x));
end $$;
revoke all on function public.org_page_stats(uuid) from public, anon;
grant execute on function public.org_page_stats(uuid) to authenticated;
