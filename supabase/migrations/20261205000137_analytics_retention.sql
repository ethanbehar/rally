-- Retention and growth for the numbers tab, and what keeps people coming back.
--   growth: accounts and sign-ups week by week, for every school together and each school on its own
--   weekly: people active each week, and how "daily" a habit rally is each week (average day / the week)
--   day n: of people who signed up, the share back the next day, a week later and a month later
--   drivers: for each thing a new person might do in their first week, the share still around in their second week
--            if they did it versus if they didn't. the bigger the gap, the more that thing keeps people.
--   first opened: what returning people open first when they come back
--   slipping / back: people who used rally last month but not in two weeks, and people who'd gone quiet and came back
-- Real accounts only.
create or replace function public.analytics_retention(school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with rp as (
      select p.id, p.created_at, p.school_id from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)),
    ev as (select e.user_id, e.at, e.name, e.screen, e.session from analytics_events e join rp on rp.id = e.user_id where e.at > now() - interval '120 days'),
    wk as (select generate_series(date_trunc('week', now()) - interval '15 weeks', date_trunc('week', now()), interval '1 week')::date as w),
    newbies as (select r.* from rp r where r.created_at < now() - interval '14 days' and r.created_at > now() - interval '120 days'),
    kept as (select n.id, exists (select 1 from ev e where e.user_id = n.id and e.at >= n.created_at + interval '7 days' and e.at < n.created_at + interval '14 days') as back from newbies n),
    did as (
      select n.id,
        exists (select 1 from org_members m where m.user_id = n.id and m.joined_at < n.created_at + interval '7 days') as joined_org,
        exists (select 1 from friendships f where (f.requester_id = n.id or f.addressee_id = n.id) and f.status = 'accepted' and f.accepted_at < n.created_at + interval '7 days') as made_friend,
        exists (select 1 from event_rsvps r where r.user_id = n.id and r.status <> 'not_going' and r.created_at < n.created_at + interval '7 days') as saved_event,
        exists (select 1 from messages x where x.sender_id = n.id and x.created_at < n.created_at + interval '7 days') as messaged,
        exists (select 1 from drop_answers a where a.user_id = n.id and a.created_at < n.created_at + interval '7 days') as answered_drop,
        exists (select 1 from tasks t where (t.poster_id = n.id or t.claimer_id = n.id) and t.created_at < n.created_at + interval '7 days') as did_task,
        exists (select 1 from push_tokens pt where pt.user_id = n.id and pt.created_at < n.created_at + interval '7 days') as notifications_on,
        (select count(distinct (e.at at time zone 'America/New_York')::date) from ev e where e.user_id = n.id and e.at < n.created_at + interval '7 days') >= 3 as three_days
      from newbies n)
  select jsonb_build_object(
    'growth', (select coalesce(jsonb_agg(jsonb_build_object('week', w.w,
        'total', (select count(*) from rp where rp.created_at < w.w + interval '7 days'),
        'signups', (select count(*) from rp where rp.created_at >= w.w and rp.created_at < w.w + interval '7 days'),
        'by', (select coalesce(jsonb_object_agg(s.short_name, (select count(*) from rp where rp.school_id = s.id and rp.created_at < w.w + interval '7 days')), '{}'::jsonb)
                 from schools s where not s.hidden and (school is null or s.id = school))) order by w.w), '[]'::jsonb) from wk w),
    'weekly', (select coalesce(jsonb_agg(jsonb_build_object('week', w.w,
        'active', (select count(distinct user_id) from ev where at >= w.w and at < w.w + interval '7 days'),
        'avg_day', (select round(avg(n), 1) from (select count(distinct user_id) n from ev where at >= w.w and at < w.w + interval '7 days' group by (at at time zone 'America/New_York')::date) z)) order by w.w), '[]'::jsonb) from wk w),
    'day_n', jsonb_build_object(
      'd1', (select round(100.0 * count(*) filter (where exists (select 1 from ev e where e.user_id = r.id and e.at >= r.created_at + interval '1 day' and e.at < r.created_at + interval '2 days')) / nullif(count(*), 0)) from rp r where r.created_at < now() - interval '2 days' and r.created_at > now() - interval '120 days'),
      'd7', (select round(100.0 * count(*) filter (where exists (select 1 from ev e where e.user_id = r.id and e.at >= r.created_at + interval '7 days' and e.at < r.created_at + interval '8 days')) / nullif(count(*), 0)) from rp r where r.created_at < now() - interval '8 days' and r.created_at > now() - interval '120 days'),
      'd30', (select round(100.0 * count(*) filter (where exists (select 1 from ev e where e.user_id = r.id and e.at >= r.created_at + interval '30 days' and e.at < r.created_at + interval '31 days')) / nullif(count(*), 0)) from rp r where r.created_at < now() - interval '31 days' and r.created_at > now() - interval '120 days'),
      'w2', (select round(100.0 * count(*) filter (where back) / nullif(count(*), 0)) from kept),
      'people', (select count(*) from newbies)),
    'drivers', (select coalesce(jsonb_agg(x order by x.gap desc nulls last), '[]'::jsonb) from (
        select k.label,
               count(*) filter (where k.v)::int as did, count(*) filter (where not k.v)::int as didnt,
               round(100.0 * count(*) filter (where k.v and kp.back) / nullif(count(*) filter (where k.v), 0)) as did_pct,
               round(100.0 * count(*) filter (where not k.v and kp.back) / nullif(count(*) filter (where not k.v), 0)) as didnt_pct,
               round(100.0 * count(*) filter (where k.v and kp.back) / nullif(count(*) filter (where k.v), 0)) - round(100.0 * count(*) filter (where not k.v and kp.back) / nullif(count(*) filter (where not k.v), 0)) as gap
          from did d join kept kp on kp.id = d.id,
          lateral (values ('joined an org', d.joined_org), ('made a friend', d.made_friend), ('saved or went to an event', d.saved_event), ('sent a message', d.messaged),
                          ('answered the daily drop', d.answered_drop), ('posted or did a task', d.did_task), ('turned on notifications', d.notifications_on), ('opened it 3+ days', d.three_days)) k(label, v)
         group by k.label) x),
    'first_opened', (select coalesce(jsonb_agg(f order by f.n desc), '[]'::jsonb) from (
        select public.feature_of(s.screen) as k, count(*)::int as n from (
          select distinct on (e.session) e.session, e.screen, e.user_id, e.at from ev e
           where e.name = 'screen' and e.session is not null and e.at > now() - interval '30 days' order by e.session, e.at) s
          join rp r on r.id = s.user_id where s.at > r.created_at + interval '1 day'
         group by 1 order by 2 desc limit 8) f),
    'slipping', (select count(*) from rp r where exists (select 1 from ev e where e.user_id = r.id and e.at > now() - interval '35 days' and e.at < now() - interval '14 days')
                   and not exists (select 1 from ev e where e.user_id = r.id and e.at > now() - interval '14 days')),
    'came_back', (select count(*) from rp r where exists (select 1 from ev e where e.user_id = r.id and e.at > now() - interval '7 days')
                   and not exists (select 1 from ev e where e.user_id = r.id and e.at > now() - interval '21 days' and e.at < now() - interval '7 days')
                   and exists (select 1 from ev e where e.user_id = r.id and e.at < now() - interval '21 days')),
    'schools', (select coalesce(jsonb_agg(jsonb_build_object('short', s.short_name, 'id', s.id) order by s.short_name), '[]'::jsonb) from schools s where not s.hidden)
  ) into res;
  return res;
end $$;
revoke all on function public.analytics_retention(uuid) from public, anon;
grant execute on function public.analytics_retention(uuid) to authenticated;
