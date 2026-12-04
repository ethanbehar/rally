-- The "how was it?" card shows who put it on (the org and its logo), when and where.
create or replace function public.event_to_rate() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'cover_path', e.cover_path, 'host', coalesce(o.name, p.full_name),
           'starts_at', e.starts_at, 'location_name', e.location_name,
           'org', case when o.id is null then null else jsonb_build_object('id', o.id, 'name', o.name, 'logo_path', o.logo_path, 'color', o.color) end,
           'host_avatar', case when o.id is null then p.avatar_path end)
    from event_rsvps r join events e on e.id = r.event_id
    left join orgs o on o.id = e.org_id left join profiles p on p.id = e.host_user_id
   where r.user_id = auth.uid() and (r.status = 'going' or r.checked_in_at is not null)
     and coalesce(e.ends_at, e.starts_at + interval '2 hours') between now() - interval '3 days' and now()
     and e.host_user_id is distinct from auth.uid()
     and not exists (select 1 from event_feedback f where f.event_id = e.id and f.user_id = auth.uid())
   order by e.starts_at desc limit 1
$$;
