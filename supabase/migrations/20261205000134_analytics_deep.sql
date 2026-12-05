-- More for the numbers tab: reach (today, this week, this month), how long and how often people use rally, new
-- versus returning people each day, weekly sign-up groups and how many of each are still coming back, how the
-- account count has grown, what got made each day, the busiest orgs, whether notifications get read, and which
-- app versions people are on. Real accounts only: the sample campus and sample people are left out.
create or replace function public.analytics_deep(days int default 30, school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(days, 1), 120); since timestamptz := now() - make_interval(days => d); res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with real_people as (
      select p.id, p.created_at, p.school_id from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)),
    ev as (select e.* from analytics_events e join real_people r on r.id = e.user_id where e.at > now() - interval '120 days'),
    cur as (select * from ev where at > since),
    firsts as (select user_id, min(at) as first_at from ev group by 1),
    sess as (select session, user_id, min(at) as a, max(at) as b, count(*) filter (where name = 'screen') as screens from cur where session is not null group by 1, 2)
  select jsonb_build_object(
    'dau', (select count(distinct user_id) from ev where at > now() - interval '1 day'),
    'wau', (select count(distinct user_id) from ev where at > now() - interval '7 days'),
    'mau', (select count(distinct user_id) from ev where at > now() - interval '30 days'),
    'session_min', (select round((extract(epoch from percentile_cont(0.5) within group (order by b - a)) / 60)::numeric, 1) from sess where b > a),
    'screens_per_session', (select round(avg(screens), 1) from sess),
    'sessions_per_person', (select round(count(*)::numeric / nullif(count(distinct user_id), 0), 1) from sess),
    -- each day: people who were new that day, and people who'd been before
    'new_vs_back', (select coalesce(jsonb_agg(jsonb_build_object('day', x.dd, 'new', x.n, 'back', x.b) order by x.dd), '[]'::jsonb) from (
        select (c.at at time zone 'America/New_York')::date dd,
               count(distinct c.user_id) filter (where (f.first_at at time zone 'America/New_York')::date = (c.at at time zone 'America/New_York')::date) n,
               count(distinct c.user_id) filter (where (f.first_at at time zone 'America/New_York')::date < (c.at at time zone 'America/New_York')::date) b
          from cur c join firsts f on f.user_id = c.user_id group by 1) x),
    -- people who joined in each of the last 8 weeks, and the share still opening rally 1, 2, 3 and 4 weeks later
    'cohorts', (select coalesce(jsonb_agg(jsonb_build_object('week', w.wk, 'size', w.size, 'w1', w.w1, 'w2', w.w2, 'w3', w.w3, 'w4', w.w4) order by w.wk desc), '[]'::jsonb) from (
        select date_trunc('week', r.created_at)::date as wk, count(*)::int as size,
          case when date_trunc('week', min(r.created_at)) + interval '14 days' <= now() then round(100.0 * count(*) filter (where exists (select 1 from ev e where e.user_id = r.id and e.at >= date_trunc('week', r.created_at) + interval '7 days' and e.at < date_trunc('week', r.created_at) + interval '14 days')) / count(*)) end as w1,
          case when date_trunc('week', min(r.created_at)) + interval '21 days' <= now() then round(100.0 * count(*) filter (where exists (select 1 from ev e where e.user_id = r.id and e.at >= date_trunc('week', r.created_at) + interval '14 days' and e.at < date_trunc('week', r.created_at) + interval '21 days')) / count(*)) end as w2,
          case when date_trunc('week', min(r.created_at)) + interval '28 days' <= now() then round(100.0 * count(*) filter (where exists (select 1 from ev e where e.user_id = r.id and e.at >= date_trunc('week', r.created_at) + interval '21 days' and e.at < date_trunc('week', r.created_at) + interval '28 days')) / count(*)) end as w3,
          case when date_trunc('week', min(r.created_at)) + interval '35 days' <= now() then round(100.0 * count(*) filter (where exists (select 1 from ev e where e.user_id = r.id and e.at >= date_trunc('week', r.created_at) + interval '28 days' and e.at < date_trunc('week', r.created_at) + interval '35 days')) / count(*)) end as w4
          from real_people r where r.created_at > now() - interval '8 weeks' group by 1) w),
    -- accounts at the end of each of the last 12 weeks
    'growth', (select coalesce(jsonb_agg(jsonb_build_object('week', g.wk, 'total', (select count(*) from real_people r where r.created_at < g.wk + interval '7 days')) order by g.wk), '[]'::jsonb)
               from (select generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week')::date as wk) g),
    -- what got made, day by day
    'made', (select coalesce(jsonb_agg(jsonb_build_object('day', m.dd, 'messages', m.msgs, 'events', m.evs, 'tasks', m.tks, 'posts', m.pts, 'comments', m.cms) order by m.dd), '[]'::jsonb) from (
        select g.dd,
          (select count(*) from messages x join real_people r on r.id = x.sender_id where (x.created_at at time zone 'America/New_York')::date = g.dd)::int as msgs,
          (select count(*) from events x join real_people r on r.id = coalesce(x.created_by, x.host_user_id) where (x.created_at at time zone 'America/New_York')::date = g.dd)::int as evs,
          (select count(*) from tasks x join real_people r on r.id = x.poster_id where (x.created_at at time zone 'America/New_York')::date = g.dd)::int as tks,
          (select count(*) from posts x join real_people r on r.id = x.author_id where (x.created_at at time zone 'America/New_York')::date = g.dd and x.deleted_at is null)::int as pts,
          (select count(*) from comments x join real_people r on r.id = x.author_id where (x.created_at at time zone 'America/New_York')::date = g.dd)::int as cms
          from (select generate_series((since at time zone 'America/New_York')::date, (now() at time zone 'America/New_York')::date, interval '1 day')::date as dd) g) m),
    -- the orgs with the most going on: messages in their channels, new members, events made
    'orgs', (select coalesce(jsonb_agg(o order by o.score desc), '[]'::jsonb) from (
        select g.id, g.name,
          (select count(*) from messages m join threads t on t.id = m.thread_id join real_people r on r.id = m.sender_id where t.org_id = g.id and m.created_at > since)::int as messages,
          (select count(*) from org_members om join real_people r on r.id = om.user_id where om.org_id = g.id and om.joined_at > since)::int as joined,
          (select count(*) from events e where e.org_id = g.id and e.created_at > since)::int as events,
          (select count(*) from messages m join threads t on t.id = m.thread_id join real_people r on r.id = m.sender_id where t.org_id = g.id and m.created_at > since)
            + 5 * (select count(*) from org_members om join real_people r on r.id = om.user_id where om.org_id = g.id and om.joined_at > since)
            + 10 * (select count(*) from events e where e.org_id = g.id and e.created_at > since) as score
          from orgs g join schools s on s.id = g.school_id
         where g.status = 'active' and not s.hidden and coalesce(g.slug, '') not like 'demo-%' and (school is null or g.school_id = school)
         order by score desc limit 8) o where o.score > 0),
    -- notifications: how many went out and how many got opened, by kind
    'notes', (select coalesce(jsonb_agg(n order by n.sent desc), '[]'::jsonb) from (
        select x.kind, count(*)::int as sent, round(100.0 * count(*) filter (where x.read_at is not null) / count(*))::int as read_pct
          from notifications x join real_people r on r.id = x.user_id where x.created_at > since group by 1 order by 2 desc limit 10) n),
    'versions', (select coalesce(jsonb_agg(v order by v.n desc), '[]'::jsonb) from (
        select coalesce(version, 'unknown') as k, count(distinct user_id)::int as n from cur group by 1 order by 2 desc limit 6) v)
  ) into res;
  return res;
end $$;
revoke all on function public.analytics_deep(int, uuid) from public, anon;
grant execute on function public.analytics_deep(int, uuid) to authenticated;
