-- Better numbers for the people running Rally and the people running clubs.
--  * analytics_overview: who's using it, which features matter, by school, what kinds of students and when.
--  * errors_overview + set_error_status: each error grouped, how many people it hit, first and last seen,
--    a 14-day trend, and whether it was marked fixed (and came back).
--  * org_insights: for officers, who their members are, who's interested, how many actually show up, and
--    what works, with history.

create table if not exists public.error_status (
  fp          text primary key,                  -- md5 of the message, so the same error groups together
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  note        text check (char_length(note) <= 200)
);
alter table public.error_status enable row level security;   -- read and written through functions only

-- which part of the app a screen belongs to
create or replace function public.feature_of(screen text) returns text
language sql immutable as $$
  select case
    when screen is null then 'other'
    when screen in ('/', '/index') then 'home feed'
    when screen like '/social%' or screen like '/chat%' or screen like '/friends%' then 'chats & friends'
    when screen like '/campus%' or screen like '/study%' or screen like '/opportunities%' then 'campus'
    when screen like '/map%' then 'map'
    when screen like '/you%' or screen like '/settings%' or screen like '/u/%' then 'profiles'
    when screen like '/event%' or screen like '/e/%' then 'events'
    when screen like '/org%' or screen like '/o/%' or screen like '/greek%' or screen like '/clubs%' then 'orgs'
    when screen like '/task%' or screen like '/money%' or screen like '/cash-out%' then 'tasks & money'
    when screen like '/compose%' or screen like '/post%' then 'posting'
    when screen like '/passport%' or screen like '/town%' or screen like '/visit%' then 'places & passport'
    when screen like '/market%' or screen like '/landlords%' or screen like '/swap%' then 'housing & market'
    when screen like '/service%' then 'services'
    when screen like '/deals%' then 'deals'
    when screen like '/home-space%' or screen like '/class%' then 'halls & class'
    when screen like '/schedule%' then 'schedule'
    when screen like '/notifications%' then 'notifications'
    else 'other' end
$$;

create or replace function public.analytics_overview(days int default 7, school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(days, 1), 90); since timestamptz := now() - make_interval(days => d);
  prev timestamptz := now() - make_interval(days => d * 2); out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with ev as (select * from public.analytics_events where at > prev and (school is null or school_id = school)),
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
      (select jsonb_build_object('name', 'went to events', 'count', count(*), 'people', count(distinct r.user_id)) from public.event_rsvps r join ppl on ppl.id = r.user_id where r.status = 'going' and r.created_at > since),
      (select jsonb_build_object('name', 'checked in at events', 'count', count(*), 'people', count(distinct r.user_id)) from public.event_rsvps r join ppl on ppl.id = r.user_id where r.checked_in_at > since),
      (select jsonb_build_object('name', 'joined orgs', 'count', count(*), 'people', count(distinct m.user_id)) from public.org_members m join ppl on ppl.id = m.user_id where m.joined_at > since),
      (select jsonb_build_object('name', 'sent messages', 'count', count(*), 'people', count(distinct m.sender_id)) from public.messages m join ppl on ppl.id = m.sender_id where m.created_at > since),
      (select jsonb_build_object('name', 'posted tasks', 'count', count(*), 'people', count(distinct t.poster_id)) from public.tasks t join ppl on ppl.id = t.poster_id where t.created_at > since),
      (select jsonb_build_object('name', 'claimed tasks', 'count', count(*), 'people', count(distinct t.claimer_id)) from public.tasks t join ppl on ppl.id = t.claimer_id where t.claimed_at > since),
      (select jsonb_build_object('name', 'made events', 'count', count(*), 'people', count(distinct e.created_by)) from public.events e join ppl on ppl.id = e.created_by where e.created_at > since),
      (select jsonb_build_object('name', 'checked in at places', 'count', count(*), 'people', count(distinct v.author_id)) from public.visits v join ppl on ppl.id = v.author_id where v.created_at > since),
      (select jsonb_build_object('name', 'added friends', 'count', count(*), 'people', count(distinct f.requester_id)) from public.friendships f join ppl on ppl.id = f.requester_id where f.created_at > since),
      (select jsonb_build_object('name', 'posted', 'count', count(*), 'people', count(distinct p.author_id)) from public.posts p join ppl on ppl.id = p.author_id where p.created_at > since)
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
revoke all on function public.analytics_overview(int, uuid) from public, anon;
grant execute on function public.analytics_overview(int, uuid) to authenticated;

create or replace function public.errors_overview(days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 90)); out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with e as (
    select md5(left(coalesce(props ->> 'message', '?'), 160)) fp, left(coalesce(props ->> 'message', '?'), 160) msg, * from public.analytics_events where name = 'error'
  ), g as (
    select fp, min(msg) msg, count(*) filter (where at > since) n, count(distinct user_id) filter (where at > since) people,
           min(at) first_at, max(at) last_at, count(*) filter (where at > now() - interval '1 day') today,
           bool_or(coalesce((props ->> 'fatal')::boolean, false)) fatal,
           array_agg(distinct platform) filter (where platform is not null) platforms,
           (array_agg(version order by at desc))[1] last_version,
           (array_agg(screen order by at desc))[1] last_screen,
           (array_agg(props ->> 'stack' order by at desc))[1] stack
      from e group by fp having count(*) filter (where at > since) > 0
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'fp', g.fp, 'message', g.msg, 'count', g.n, 'people', g.people, 'first', g.first_at, 'last', g.last_at, 'today', g.today,
      'fatal', g.fatal, 'platforms', g.platforms, 'version', g.last_version, 'screen', g.last_screen, 'stack', left(g.stack, 600),
      'resolved_at', s.resolved_at, 'note', s.note,
      'status', case when s.resolved_at is null then (case when g.first_at > now() - interval '2 days' then 'new' else 'open' end)
                     when g.last_at > s.resolved_at then 'back' else 'fixed' end,
      'since_fix', (select count(*) from e where e.fp = g.fp and s.resolved_at is not null and e.at > s.resolved_at),
      'trend', (select jsonb_agg(coalesce(c, 0) order by dd) from generate_series((now() at time zone 'America/New_York')::date - 13, (now() at time zone 'America/New_York')::date, interval '1 day') dd
                  left join (select (at at time zone 'America/New_York')::date d2, count(*) c from e where e.fp = g.fp group by 1) z on z.d2 = dd::date)
    ) order by (case when s.resolved_at is null or g.last_at > s.resolved_at then 0 else 1 end), g.fatal desc, g.people desc, g.n desc), '[]'::jsonb)
    into out
    from g left join public.error_status s on s.fp = g.fp;
  return jsonb_build_object('errors', out, 'people_hit', (select count(distinct user_id) from public.analytics_events where name = 'error' and at > since),
    'people_active', (select count(distinct user_id) from public.analytics_events where at > since));
end $$;
revoke all on function public.errors_overview(int) from public, anon;
grant execute on function public.errors_overview(int) to authenticated;

create or replace function public.set_error_status(f text, fixed boolean, why text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  insert into public.error_status (fp, resolved_at, resolved_by, note) values (f, case when fixed then now() end, auth.uid(), nullif(left(trim(coalesce(why, '')), 200), ''))
  on conflict (fp) do update set resolved_at = excluded.resolved_at, resolved_by = excluded.resolved_by, note = coalesce(excluded.note, error_status.note);
end $$;
revoke all on function public.set_error_status(text, boolean, text) from public, anon;
grant execute on function public.set_error_status(text, boolean, text) to authenticated;

-- ---------- for club officers ----------
create or replace function public.org_insights(o uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not (public.is_org_officer(o) or public.is_admin()) then raise exception 'officers only'; end if;
  with mem as (select m.*, p.class_year, lower(p.major) major from public.org_members m join public.profiles p on p.id = m.user_id where m.org_id = o and m.status = 'active'),
  ev as (select e.id, e.title, e.starts_at, e.cover_path,
           (select count(*) from public.event_rsvps r where r.event_id = e.id and r.status = 'going') going,
           (select count(*) from public.event_rsvps r where r.event_id = e.id and r.status = 'saved') saved,
           (select count(*) from public.event_rsvps r where r.event_id = e.id and r.checked_in_at is not null) came,
           (select count(*) from public.event_rsvps r where r.event_id = e.id and r.checked_in_at is not null and r.user_id not in (select user_id from mem)) came_new
         from public.events e where e.org_id = o),
  past as (select * from ev where starts_at < now()),
  att as (select r.user_id, count(*) n, max(e.starts_at) last from public.event_rsvps r join public.events e on e.id = r.event_id
           where e.org_id = o and r.checked_in_at is not null group by 1),
  views as (select user_id, at from public.analytics_events where name in ('org_view', 'event_view') and props ->> 'org' = o::text)
  select jsonb_build_object(
    'members', (select count(*) from mem),
    'joined_30', (select count(*) from mem where joined_at > now() - interval '30 days'),
    'joined_prev_30', (select count(*) from mem where joined_at between now() - interval '60 days' and now() - interval '30 days'),
    'growth', (select coalesce(jsonb_agg(jsonb_build_object('week', w, 'total', (select count(*) from mem where joined_at < w + interval '7 days')) order by w), '[]'::jsonb)
               from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w),
    'years', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by k), '[]'::jsonb) from (select coalesce(class_year::text, 'not set') k, count(*) n from mem group by 1) x),
    'majors', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (select major k, count(*) n from mem where major is not null group by 1 order by 2 desc limit 6) x),
    'show_rate', (select round(100.0 * sum(came) / nullif(sum(going), 0)) from past where starts_at > now() - interval '120 days'),
    'show_rate_prev', (select round(100.0 * sum(came) / nullif(sum(going), 0)) from past where starts_at between now() - interval '240 days' and now() - interval '120 days'),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'at', starts_at, 'cover', cover_path, 'going', going, 'saved', saved, 'came', came, 'new', came_new) order by starts_at desc), '[]'::jsonb)
               from (select * from ev order by starts_at desc limit 16) x),
    'active_members_pct', (select round(100.0 * count(*) filter (where exists (select 1 from att where att.user_id = mem.user_id and att.last > now() - interval '45 days')) / nullif(count(*), 0)) from mem),
    'regulars', (select count(*) from att where n >= 3 and user_id in (select user_id from mem)),
    'drifting', (select count(*) from mem where joined_at < now() - interval '30 days' and not exists (select 1 from att where att.user_id = mem.user_id and att.last > now() - interval '45 days')),
    'never_came', (select count(*) from mem where not exists (select 1 from att where att.user_id = mem.user_id)),
    'saved_not_going', (select count(distinct r.user_id) from public.event_rsvps r join ev on ev.id = r.event_id where ev.starts_at > now() and r.status = 'saved'),
    -- what works: turnout by day of week and by time of day
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('d', dw, 'avg', a, 'n', n) order by dw), '[]'::jsonb)
               from (select extract(dow from starts_at at time zone 'America/New_York')::int dw, round(avg(came)) a, count(*) n from past group by 1) x),
    'by_time', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'avg', a, 'n', n)), '[]'::jsonb)
                from (select case when extract(hour from starts_at at time zone 'America/New_York') < 12 then 'morning'
                                  when extract(hour from starts_at at time zone 'America/New_York') < 17 then 'afternoon'
                                  when extract(hour from starts_at at time zone 'America/New_York') < 21 then 'evening' else 'late' end k, round(avg(came)) a, count(*) n
                        from past group by 1) x),
    'interest', jsonb_build_object(
      'page_views_30', (select count(*) from views where at > now() - interval '30 days'),
      'viewers_30', (select count(distinct user_id) from views where at > now() - interval '30 days'),
      'viewers_not_members', (select count(distinct user_id) from views where at > now() - interval '30 days' and user_id not in (select user_id from mem)),
      'followers', (select count(*) from public.org_follows f where f.org_id = o)),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'n', att.n) order by att.n desc), '[]'::jsonb)
            from (select * from att where user_id in (select user_id from mem) order by n desc limit 5) att join public.profiles p on p.id = att.user_id)
  ) into out;
  return out;
end $$;
grant execute on function public.org_insights(uuid) to authenticated;
