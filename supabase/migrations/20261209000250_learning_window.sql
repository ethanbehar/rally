-- Exploring vs using. When people are learning rally they tap around to see what's there, which isn't how they use it
-- once they know it, and mixing the two skews both. Time is the wrong measure (someone can sign up and not open it for
-- days, or learn it all in an hour), so each event is labelled as it comes in:
--   explore = true  when it's in the person's first 3 visits (sessions), or it's the first time they've opened that
--                   page or tapped that button (a regular finding a new feature is exploring it too)
--   explore = false otherwise: a repeat, by someone who knows the app
-- explore_done records when each person started their 4th visit; things they made before that (joins, messages,
-- RSVPs) count as exploring too. The usage numbers and the analytics view split on this, and analytics_first_visits
-- reports on the first visits themselves.

alter table public.analytics_events add column if not exists explore boolean;
create index if not exists analytics_events_seen on public.analytics_events (user_id, name, screen);
create table if not exists public.explore_done (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  at      timestamptz not null
);
alter table public.explore_done enable row level security;   -- read through the analytics functions only

create or replace function public.label_explore() returns trigger
language plpgsql security definer set search_path = public as $$
declare visits int;
begin
  if new.user_id is null then return new; end if;
  if exists (select 1 from explore_done where user_id = new.user_id) then
    new.explore := false;
  else
    select count(distinct session) into visits from analytics_events where user_id = new.user_id and session is distinct from new.session and session is not null;
    if visits >= 3 and new.session is not null then
      insert into explore_done (user_id, at) values (new.user_id, new.at) on conflict do nothing;
      new.explore := false;
    else
      new.explore := true;
    end if;
  end if;
  -- the first time on a page, or on a button or text box, is exploring whoever you are
  if not new.explore and new.name in ('screen', 'tap', 'field') and not exists (
      select 1 from analytics_events x where x.user_id = new.user_id and x.name = new.name and x.screen is not distinct from new.screen
         and (new.name = 'screen' or x.props ->> 'label' is not distinct from new.props ->> 'label')) then
    new.explore := true;
  end if;
  return new;
end $$;
drop trigger if exists analytics_events_explore on public.analytics_events;
create trigger analytics_events_explore before insert on public.analytics_events for each row execute function public.label_explore();

-- label what's already there the same way
insert into public.explore_done (user_id, at)
select user_id, min(at) from (
  select user_id, session, at, dense_rank() over (partition by user_id order by first_at, session) visit
    from (select user_id, session, at, min(at) over (partition by user_id, session) first_at from public.analytics_events where user_id is not null and session is not null) a) b
 where visit = 4 group by user_id
on conflict do nothing;
update public.analytics_events e set explore = (e.at < coalesce(d.at, 'infinity'))
  from (select e2.id, d2.at from public.analytics_events e2 left join public.explore_done d2 on d2.user_id = e2.user_id where e2.user_id is not null) d
 where d.id = e.id;
update public.analytics_events e set explore = true
  from (select id, row_number() over (partition by user_id, name, screen, case when name = 'screen' then '' else coalesce(props ->> 'label', '') end order by at, id) k
          from public.analytics_events where user_id is not null and name in ('screen', 'tap', 'field')) f
 where f.id = e.id and f.k = 1 and not e.explore;

drop function if exists public.analytics_overview(int, uuid);
create or replace function public.analytics_overview(days int default 7, school uuid default null, phase text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(days, 1), 90); since timestamptz := now() - make_interval(days => d);
  prev timestamptz := now() - make_interval(days => d * 2); out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  -- phase: null for everything; 'learning' for only what people did in their first days on rally (exploring);
  -- 'settled' for only what they did after (how people use it once they know it)
  with ev as (select a.* from public.analytics_events a 
               where a.at > prev and (school is null or a.school_id = school)
                 and (phase is null or a.explore = (phase = 'learning'))),
  cur as (select * from ev where at > since),
  ppl as (select * from public.profiles where deleted_at is null and (school is null or school_id = school) and school_email not like 'demo.%'),
  act as (select distinct user_id from cur where user_id is not null),
  was as (select distinct user_id from ev where at <= since and user_id is not null),
  sess as (select user_id, count(distinct session) n from cur where user_id is not null group by 1)
  select jsonb_build_object(
    'people', (select count(*) from act),
    'people_before', (select count(*) from was),
    'today', (select count(distinct user_id) from cur where at > now() - interval '1 day'),
    'sessions', (select count(distinct session) from cur),
    'users', (select count(*) from ppl),
    'signups', (select count(*) from ppl where created_at > since),
    'signups_before', (select count(*) from ppl where created_at between prev and since),
    'verified_pct', (select round(100.0 * count(*) filter (where verified) / nullif(count(*), 0)) from ppl),
    'came_back_pct', (select round(100.0 * count(*) filter (where user_id in (select user_id from act)) / nullif(count(*), 0)) from was),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', dd, 'people', c, 'sessions', s) order by dd), '[]'::jsonb)
              from (select (at at time zone 'America/New_York')::date dd, count(distinct user_id) c, count(distinct session) s from cur group by 1) x),
    'features', (select coalesce(jsonb_agg(jsonb_build_object('name', f, 'views', v, 'people', p, 'before', b) order by p desc, v desc), '[]'::jsonb)
                 from (select public.feature_of(screen) f, count(*) filter (where at > since) v, count(distinct user_id) filter (where at > since) p,
                              count(distinct user_id) filter (where at <= since) b
                         from ev where name = 'screen' group by 1) x where v > 0),
    'screens', (select coalesce(jsonb_agg(jsonb_build_object('name', screen, 'views', c, 'people', p) order by c desc), '[]'::jsonb)
                from (select screen, count(*) c, count(distinct user_id) p from cur where name = 'screen' and screen is not null group by 1 order by 2 desc limit 20) x),
    -- what people actually did, straight from the data
    'actions', jsonb_build_array(
      (select jsonb_build_object('name', 'went to events', 'count', count(*), 'people', count(distinct r.user_id)) from public.event_rsvps r join ppl on ppl.id = r.user_id where r.status = 'going' and r.created_at > since and (phase is null or (phase = 'learning') = (r.created_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'checked in at events', 'count', count(*), 'people', count(distinct r.user_id)) from public.event_rsvps r join ppl on ppl.id = r.user_id where r.checked_in_at > since and (phase is null or (phase = 'learning') = (r.checked_in_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'joined orgs', 'count', count(*), 'people', count(distinct m.user_id)) from public.org_members m join ppl on ppl.id = m.user_id where m.joined_at > since and (phase is null or (phase = 'learning') = (m.joined_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'sent messages', 'count', count(*), 'people', count(distinct m.sender_id)) from public.messages m join ppl on ppl.id = m.sender_id where m.created_at > since and (phase is null or (phase = 'learning') = (m.created_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'posted tasks', 'count', count(*), 'people', count(distinct t.poster_id)) from public.tasks t join ppl on ppl.id = t.poster_id where t.created_at > since and (phase is null or (phase = 'learning') = (t.created_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'claimed tasks', 'count', count(*), 'people', count(distinct t.claimer_id)) from public.tasks t join ppl on ppl.id = t.claimer_id where t.claimed_at > since and (phase is null or (phase = 'learning') = (t.claimed_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'made events', 'count', count(*), 'people', count(distinct e.created_by)) from public.events e join ppl on ppl.id = e.created_by where e.created_at > since and (phase is null or (phase = 'learning') = (e.created_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'checked in at places', 'count', count(*), 'people', count(distinct v.author_id)) from public.visits v join ppl on ppl.id = v.author_id where v.created_at > since and (phase is null or (phase = 'learning') = (v.created_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'added friends', 'count', count(*), 'people', count(distinct f.requester_id)) from public.friendships f join ppl on ppl.id = f.requester_id where f.created_at > since and (phase is null or (phase = 'learning') = (f.created_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity')))),
      (select jsonb_build_object('name', 'posted', 'count', count(*), 'people', count(distinct p.author_id)) from public.posts p join ppl on ppl.id = p.author_id where p.created_at > since and (phase is null or (phase = 'learning') = (p.created_at < coalesce((select ed.at from public.explore_done ed where ed.user_id = ppl.id), 'infinity'))))
    ),
    'searches', (select coalesce(jsonb_agg(jsonb_build_object('q', q, 'count', c, 'people', p) order by c desc), '[]'::jsonb)
                 from (select lower(props ->> 'q') q, count(*) c, count(distinct user_id) p from cur where name = 'search' and props ? 'q' group by 1 order by 2 desc limit 15) x),
    'schools', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.short_name, 'users', (select count(*) from public.profiles p where p.school_id = s.id and p.deleted_at is null and p.school_email not like 'demo.%'),
                  'active', (select count(distinct user_id) from public.analytics_events a where a.school_id = s.id and a.at > since),
                  'orgs', (select count(*) from public.orgs o where o.school_id = s.id and not o.unclaimed and o.status = 'active')) order by s.short_name), '[]'::jsonb)
                from public.schools s where exists (select 1 from public.profiles p where p.school_id = s.id)),
    -- who the active students are
    'years', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by k), '[]'::jsonb)
              from (select coalesce(p.class_year::text, 'not set') k, count(*) n from act join public.profiles p on p.id = act.user_id group by 1) x),
    'majors', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb)
               from (select lower(p.major) k, count(*) n from act join public.profiles p on p.id = act.user_id where p.major is not null group by 1 order by 2 desc limit 8) x),
    'platforms', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb)
                  from (select coalesce(platform, '?') k, count(distinct user_id) n from cur group by 1) x),
    'kinds', jsonb_build_object(
      'in_an_org', (select round(100.0 * count(*) filter (where exists (select 1 from public.org_members m where m.user_id = act.user_id and m.status = 'active')) / nullif(count(*), 0)) from act),
      'officers', (select round(100.0 * count(*) filter (where exists (select 1 from public.org_members m where m.user_id = act.user_id and m.status = 'active' and m.role in ('owner', 'officer'))) / nullif(count(*), 0)) from act),
      'has_friends', (select round(100.0 * count(*) filter (where exists (select 1 from public.friendships f where f.status = 'accepted' and act.user_id in (f.requester_id, f.addressee_id))) / nullif(count(*), 0)) from act),
      'shares_location', (select round(100.0 * count(*) filter (where p.location_mode is not null and p.location_mode::text <> 'off') / nullif(count(*), 0)) from act join public.profiles p on p.id = act.user_id),
      'did_task', (select round(100.0 * count(*) filter (where exists (select 1 from public.tasks t where act.user_id in (t.poster_id, t.claimer_id))) / nullif(count(*), 0)) from act)
    ),
    'regulars', jsonb_build_object(
      'once', (select count(*) from sess where n = 1), 'few', (select count(*) from sess where n between 2 and 3),
      'often', (select count(*) from sess where n between 4 and 9), 'daily', (select count(*) from sess where n >= 10)),
    -- weekday (0 = sunday) by hour, in New York time
    'when', (select coalesce(jsonb_agg(jsonb_build_object('d', dw, 'h', hr, 'n', n)), '[]'::jsonb)
             from (select extract(dow from at at time zone 'America/New_York')::int dw, extract(hour from at at time zone 'America/New_York')::int hr, count(distinct session) n
                     from cur group by 1, 2) x),
    'funnel', jsonb_build_object(
      'signed_up', (select count(*) from ppl), 'set_up', (select count(*) from ppl where onboarded),
      'joined_org', (select count(*) from ppl where exists (select 1 from public.org_members m where m.user_id = ppl.id)),
      'went_to_event', (select count(*) from ppl where exists (select 1 from public.event_rsvps r where r.user_id = ppl.id and r.status = 'going')),
      'messaged', (select count(*) from ppl where exists (select 1 from public.messages m where m.sender_id = ppl.id)))
  ) into out;
  return out;
end $$;
revoke all on function public.analytics_overview(int, uuid, text) from public, anon;
grant execute on function public.analytics_overview(int, uuid, text) to authenticated;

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
         ),
    -- which kind of device each visit was on, from how it opened
    dv as (select distinct on (e.session) e.session,
                  case when e.props ->> 'device' in ('iphone', 'android phone') or e.props ->> 'source' = 'phone app' then 'phone' else 'computer' end as kind
             from analytics_events e where e.name = 'app_open' and e.at > since - interval '1 day' and not (e.props ? 'resumed')
            order by e.session, e.at),
    ev as (select e.user_id, e.name, e.props from analytics_events e join rp on rp.id = e.user_id
             left join dv on dv.session = e.session
            where e.at > since and e.screen = page and e.name in ('screen', 'section', 'tap', 'field')
              and (device is null or dv.kind = device)
              -- who: 'new' = exploring (someone's first visits, or their first time on this button), 'settled' = the rest
              and (who is null or e.explore = (who = 'new'))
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



-- The first visits, for people who signed up in the period: the first one, what they try, what they do first, where
-- the ones who never came back stopped.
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
