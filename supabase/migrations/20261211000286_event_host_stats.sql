-- For an event's hosts: how it's doing, from people opening it to people turning up, in one call.
create or replace function public.event_host_stats(e uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k text := 'event:' || e;
begin
  if not public.is_event_host(e) and not public.is_admin() then raise exception 'hosts only'; end if;
  return jsonb_build_object(
    'opened', (select count(distinct user_id) from analytics_events where name = 'item' and props ->> 'item' = k and props ->> 'act' = 'open'),
    'shared', (select count(distinct user_id) from analytics_events where name = 'item' and props ->> 'item' = k and props ->> 'act' = 'share'),
    'link_opens', (select count(*) from share_opens where event_id = e),
    'saved', (select count(*) from event_rsvps where event_id = e and status = 'saved'),
    'going', (select count(*) from event_rsvps where event_id = e and status = 'going'),
    'came', (select count(*) from event_rsvps where event_id = e and checked_in_at is not null),
    'going_week', (select coalesce(jsonb_agg(jsonb_build_object('day', g.d, 'n', (select count(*) from event_rsvps r where r.event_id = e and r.status = 'going'
                      and (r.created_at at time zone 'America/New_York')::date = g.d)) order by g.d), '[]'::jsonb)
                   from (select ((now() at time zone 'America/New_York')::date - i) as d from generate_series(0, 6) i) g));
end $$;
revoke all on function public.event_host_stats(uuid) from public, anon;
grant execute on function public.event_host_stats(uuid) to authenticated, service_role;
