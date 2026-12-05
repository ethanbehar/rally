-- How people move through rally:
--   sources: how each visit started (a notification, a link to something someone sent, the home screen app, a
--            browser, coming back to the app already open), with people and visits
--   pages:   every page with its views and people, for picking one to look into
--   page:    for the page picked, where people arrived from, what they tapped there, and where they went next
--            (another page, or they left)
--   notes:   notifications by kind: people they went to, and people who opened them
create or replace function public.analytics_flow(days int default 30, school uuid default null, page text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 120)); res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with rp as (
      select p.id from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)),
    ev as (select e.id, e.user_id, e.session, e.name, e.screen, e.props, e.at from analytics_events e join rp on rp.id = e.user_id where e.at > since),
    -- each event with the page before and after it in the same visit
    sc as (select e.*, lag(e.screen) over w as prev_screen, lead(e.screen) over w as next_screen, lead(e.name) over w as next_name
             from ev e where e.name in ('screen', 'app_close') window w as (partition by e.session order by e.at, e.id))
  select jsonb_build_object(
    'sources', (select coalesce(jsonb_agg(x order by x.visits desc), '[]'::jsonb) from (
        select coalesce(props ->> 'source', case when (props ->> 'resumed') = 'true' then 'back to the open app' else 'not recorded yet' end) as k,
               count(*)::int as visits, count(distinct user_id)::int as people
          from ev where name = 'app_open' group by 1) x),
    'entries', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select props ->> 'entry' as k, count(*)::int as n from ev where name = 'app_open' and (props ->> 'source') = 'a link to something' group by 1 order by 2 desc limit 8) x),
    'sites', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select props ->> 'site' as k, count(*)::int as n from ev where name = 'app_open' and props ->> 'site' is not null group by 1 order by 2 desc limit 8) x),
    'pages', (select coalesce(jsonb_agg(x order by x.views desc), '[]'::jsonb) from (
        select screen as k, public.feature_of(screen) as feature, count(*)::int as views, count(distinct user_id)::int as people
          from ev where name = 'screen' and screen is not null group by 1 order by 3 desc limit 40) x),
    'page', case when page is null then null else jsonb_build_object(
      'views', (select count(*) from sc where name = 'screen' and screen = page),
      'people', (select count(distinct user_id) from sc where name = 'screen' and screen = page),
      'from', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
          select coalesce(prev_screen, 'opened the app here') as k, count(*)::int as n from sc where name = 'screen' and screen = page group by 1 order by 2 desc limit 8) x),
      'next', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
          select case when next_name = 'app_close' or next_name is null then 'left rally' else next_screen end as k, count(*)::int as n
            from sc where name = 'screen' and screen = page group by 1 order by 2 desc limit 8) x),
      'taps', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
          select props ->> 'label' as k, count(*)::int as n, count(distinct user_id)::int as people
            from ev where name = 'tap' and screen = page group by 1 order by 2 desc limit 12) x)) end,
    'notes', (select coalesce(jsonb_agg(x order by x.sent desc), '[]'::jsonb) from (
        select n.kind, count(*)::int as sent, count(distinct n.user_id)::int as people,
               count(distinct n.user_id) filter (where n.read_at is not null)::int as opened_people,
               count(*) filter (where n.read_at is not null)::int as opened
          from notifications n join rp on rp.id = n.user_id where n.created_at > since group by 1 order by 2 desc limit 12) x)
  ) into res;
  return res;
end $$;
revoke all on function public.analytics_flow(int, uuid, text) from public, anon;
grant execute on function public.analytics_flow(int, uuid, text) to authenticated;
