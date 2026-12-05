-- While an officer picks a time for their org's event: how many officers and members have a class or a busy time
-- then. Numbers only, never who. Times are read on the school's clock (eastern for every school so far).
create or replace function public.org_busy_at(o uuid, s timestamptz, e timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare loc timestamp := s at time zone 'America/New_York'; d int := extract(dow from loc)::int;
  a int := extract(hour from loc)::int * 60 + extract(minute from loc)::int; b int; le timestamp;
begin
  if not (public.is_org_officer(o) or public.is_admin()) then raise exception 'for the org''s officers'; end if;
  if e is null then b := least(a + 60, 1440);
  else le := e at time zone 'America/New_York'; b := case when le::date = loc::date then extract(hour from le)::int * 60 + extract(minute from le)::int else 1440 end; end if;
  return (select jsonb_build_object(
      'officers', count(*) filter (where m.role <> 'member'),
      'officers_busy', count(*) filter (where m.role <> 'member' and busy),
      'members', count(*),
      'members_busy', count(*) filter (where busy))
    from (select m.role, exists (select 1 from class_blocks k where k.user_id = m.user_id and d = any (k.days) and k.start_min < b and k.end_min > a) busy
            from org_members m where m.org_id = o and m.status = 'active' and m.user_id <> auth.uid()) m);
end $$;
revoke all on function public.org_busy_at(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.org_busy_at(uuid, timestamptz, timestamptz) to authenticated;
