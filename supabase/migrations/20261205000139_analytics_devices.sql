-- What people use rally on: iphone, android phone, ipad, mac, windows... and whether it's the home screen app or a
-- browser. From the device the app reports when a visit starts.
create or replace function public.analytics_devices(days int default 30, school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 120)); res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with rp as (
      select p.id from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)),
    opens as (
      select distinct on (e.user_id) e.user_id, e.props, e.platform from analytics_events e join rp on rp.id = e.user_id
       where e.name = 'app_open' and e.at > since order by e.user_id, e.at desc)
  select jsonb_build_object(
    'devices', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select coalesce(props ->> 'device', case platform when 'ios' then 'iphone' when 'android' then 'android phone' else 'not recorded yet' end) as k, count(*)::int as n
          from opens group by 1) x),
    'how', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select case when platform in ('ios', 'android') then 'phone app' when (props ->> 'standalone') = 'true' then 'home screen app' when props ? 'standalone' then 'browser' else 'not recorded yet' end as k, count(*)::int as n
          from opens group by 1) x)
  ) into res;
  return res;
end $$;
revoke all on function public.analytics_devices(int, uuid) from public, anon;
grant execute on function public.analytics_devices(int, uuid) to authenticated;
