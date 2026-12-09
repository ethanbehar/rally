-- A club's weekly hours (tuning hours, the gear room, an open studio) on its public page too: they're the club's
-- standing public times, like its meetings. Read-only, for anyone, only for active clubs; no members, no notes from
-- officers beyond what the club wrote on the hour itself.
create or replace function public.public_org_hours(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.hours_json(h) order by h.kind, h.days[1], h.starts, h.title), '[]'::jsonb)
    from org_hours h join orgs og on og.id = h.org_id
   where h.org_id = o and og.status = 'active' and (h.until is null or h.until >= public.hours_today())
$$;
revoke all on function public.public_org_hours(uuid) from public;
grant execute on function public.public_org_hours(uuid) to anon, authenticated;
