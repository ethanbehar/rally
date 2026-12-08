-- The analytics view: an admin turns it on and every button and text box on the screen they're looking at shows how
-- many times it was tapped and by how many people. One screen at a time, optionally one tab inside it (the post
-- menu's task / event / pin / post), filtered by days, school, phone or computer, and everyone or only people new
-- this week. Taps ('tap') and text boxes ('field') are recorded by the web app with the app's own words only.
create or replace function public.analytics_taps(days int default 7, school uuid default null, page text default null,
                                                section text default null, device text default null, who text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 120)); res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if page is null then return jsonb_build_object('visitors', 0, 'items', '[]'::jsonb); end if;
  with rp as (
      select p.id from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)
         and (who is distinct from 'new' or p.created_at > now() - interval '7 days')),
    -- which kind of device each visit was on, from how it opened
    dv as (select distinct on (e.session) e.session,
                  case when e.props ->> 'device' in ('iphone', 'android phone') or e.props ->> 'source' = 'phone app' then 'phone' else 'computer' end as kind
             from analytics_events e where e.name = 'app_open' and e.at > since - interval '1 day' and not (e.props ? 'resumed')
            order by e.session, e.at),
    ev as (select e.user_id, e.name, e.props from analytics_events e join rp on rp.id = e.user_id
             left join dv on dv.session = e.session
            where e.at > since and e.screen = page and e.name in ('screen', 'section', 'tap', 'field')
              and (device is null or dv.kind = device)
              and (section is null or e.name = 'screen' or e.props ->> 'section' = section))
  select jsonb_build_object(
    -- people who opened the screen (or, with a tab picked, who were on that tab)
    'visitors', (select count(distinct user_id)::int from ev
                  where case when section is null then name = 'screen' else name in ('section', 'tap', 'field') end),
    'items', (select coalesce(jsonb_agg(x order by x.taps desc), '[]'::jsonb) from (
        select props ->> 'label' as label, name as kind, count(*)::int as taps, count(distinct user_id)::int as people
          from ev where name in ('tap', 'field') and coalesce(props ->> 'label', '') not in ('', 'an item', 'a field')
         group by 1, 2 order by 3 desc limit 200) x)
  ) into res;
  return res;
end $$;
revoke all on function public.analytics_taps(int, uuid, text, text, text, text) from public, anon;
grant execute on function public.analytics_taps(int, uuid, text, text, text, text) to authenticated;
