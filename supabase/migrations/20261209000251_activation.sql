-- One more number for the dashboard's glance: of new people, how many did something real while learning the app,
-- not just looked around. Same function as 250 with 'activated' added.
create or replace function public.analytics_first_visits(days int default 30, school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 120)); out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with np as (   -- the new people: signed up in the period
      select p.id, p.created_at, coalesce(d.at, 'infinity'::timestamptz) done from profiles p join schools s on s.id = p.school_id
        left join explore_done d on d.user_id = p.id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and p.created_at > since
         and (school is null or p.school_id = school)),
    ev as (select e.* from analytics_events e join np on np.id = e.user_id where e.at < np.done),   -- their first 3 visits
    fs as (select distinct on (user_id) user_id, session from ev where session is not null order by user_id, at),
    fe as (select ev.* from ev join fs on fs.user_id = ev.user_id and fs.session = ev.session),   -- the very first one
    fstat as (select user_id, extract(epoch from max(at) - min(at)) / 60.0 mins, count(*) filter (where name = 'screen') screens,
                     count(*) filter (where name = 'tap') taps from fe group by 1),
    fpath as (select user_id, (array_agg(screen order by first_at))[1:4] path from (
                select user_id, screen, min(at) first_at from fe where name = 'screen' and screen is not null group by 1, 2) x group by 1),
    -- what they open in their first visits, next to what people past them open (repeat visits only)
    newf as (select public.feature_of(screen) f, count(distinct user_id) n from ev where name = 'screen' group by 1),
    reg as (select distinct e.user_id from analytics_events e where e.at > since and not e.explore and (school is null or e.school_id = school)),
    regf as (select public.feature_of(e.screen) f, count(distinct e.user_id) n from analytics_events e
              where e.name = 'screen' and e.at > since and not e.explore and (school is null or e.school_id = school) group by 1),
    visits as (select np.id, (select count(distinct session) from analytics_events e where e.user_id = np.id) n from np),
    lastp as (select distinct on (fe.user_id) fe.user_id, fe.screen from fe where fe.name = 'screen' order by fe.user_id, fe.at desc),
    fst as (   -- the first real things people do, before their 4th visit: how many, and how many visits in it was
      select 'joined an org' k, np.id, min(m.joined_at) t from np join org_members m on m.user_id = np.id where m.joined_at < np.done group by 2
      union all select 'said going to an event', np.id, min(r.created_at) from np join event_rsvps r on r.user_id = np.id and r.status = 'going' where r.created_at < np.done group by 2
      union all select 'added a friend', np.id, min(f.created_at) from np join friendships f on f.requester_id = np.id where f.created_at < np.done group by 2
      union all select 'sent a message', np.id, min(m.created_at) from np join messages m on m.sender_id = np.id where m.created_at < np.done group by 2
      union all select 'posted', np.id, min(p.created_at) from np join posts p on p.author_id = np.id where p.created_at < np.done group by 2)
  select jsonb_build_object(
    'people', (select count(*) from np),
    -- got going: did at least one real thing (joined an org, said going, added a friend, messaged, posted) before
    -- their 4th visit. the clearest sign someone got past looking around
    'activated', (select count(distinct id) from fst),
    'opened', (select count(distinct user_id) from ev),
    'first_visit', jsonb_build_object(
      'mins', (select round((percentile_cont(0.5) within group (order by mins))::numeric, 1) from fstat),
      'screens', (select percentile_cont(0.5) within group (order by screens) from fstat),
      'taps', (select percentile_cont(0.5) within group (order by taps) from fstat)),
    'paths', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
               select array_to_string(path, ' → ') k, count(*) n from fpath group by 1 order by 2 desc limit 8) x),
    'tried', (select coalesce(jsonb_agg(jsonb_build_object('k', coalesce(newf.f, regf.f), 'new', coalesce(newf.n, 0), 'reg', coalesce(regf.n, 0))
                                        order by coalesce(newf.n, 0) desc, coalesce(regf.n, 0) desc), '[]'::jsonb)
              from newf full join regf on regf.f = newf.f where coalesce(newf.f, regf.f) <> 'other'),
    'regulars', (select count(*) from reg),
    'firsts', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n, 'visit', v) order by n desc), '[]'::jsonb) from (
                select fst.k, count(*) n, percentile_disc(0.5) within group (order by (
                         select count(distinct e.session) from analytics_events e where e.user_id = fst.id and e.at <= fst.t)) v
                  from fst group by 1) x),
    -- came back: a second visit at all, and made it past the first three
    'came_back', jsonb_build_object('second', (select count(*) from visits where n >= 2), 'fourth', (select count(*) from visits where n >= 4),
                                    'of', (select count(*) from visits where n >= 1)),
    'stopped', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
                 select lastp.screen k, count(*) n from lastp join visits v on v.id = lastp.user_id and v.n = 1
                  join np on np.id = lastp.user_id and np.created_at < now() - interval '1 day' group by 1 order by 2 desc limit 8) x),
    'taps', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (
              select (props ->> 'label') || ' · ' || coalesce(screen, '?') k, count(distinct user_id) n from fe
               where name = 'tap' and coalesce(props ->> 'label', '') not in ('', 'an item') group by 1 order by 2 desc limit 12) x)
  ) into out;
  return out;
end $$;
revoke all on function public.analytics_first_visits(int, uuid) from public, anon;
grant execute on function public.analytics_first_visits(int, uuid) to authenticated;
