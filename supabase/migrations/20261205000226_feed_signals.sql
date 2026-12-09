-- What the feed (and search, and the org lists) learns from what people actually do, and what's catching on.
--
-- 1. Your own pull toward orgs, people, kinds of things and categories, from the last 60 days: what you opened,
--    enlarged and shared (the app records these as 'item' events), what you saved, upvoted and commented on, the
--    orgs you follow and belong to. Recent things count more (a 30-day half-life-ish decay). Orgs whose things
--    you keep scrolling past without ever opening one get a small push down.
-- 2. What your friends have saved, upvoted or commented on lately (public actions only, never what they opened).
-- 3. What's trending at your school: the events and posts the most different people engaged with in the last day,
--    counted fairly (one person can't push something up alone) and weighed against how many people saw it.
--
-- The app turns these into one order. Trending is also how a post leaves the people closest to it: once it
-- trends, or a friend of yours engages with it, it reaches you even if you're not in its circle.

-- items are recorded as 'event:<id>', 'post:<id>', 'task:<id>', 'org:<id>' (an org page), 'person:<id>' (a profile)
create index if not exists analytics_events_items on public.analytics_events (school_id, at) where name = 'item';

create or replace function public.feed_signals() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); sch uuid := public.my_school(); n int; res jsonb;
begin
  if me is null then return '{}'::jsonb; end if;
  select count(*) into n from profiles where school_id = sch and onboarded and deleted_at is null;
  with
  -- ---------- 1. me ----------
  acts as (
    select props ->> 'item' k, case props ->> 'act' when 'share' then 3.0 when 'enlarge' then 1.5 when 'open' then 1.0 else 0.5 end w, at
      from analytics_events where user_id = me and name = 'item' and at > now() - interval '60 days'
    union all
    select 'event:' || event_id, case when checked_in_at is not null then 6.0 when status = 'going' then 4.0 else 3.0 end, created_at
      from event_rsvps where user_id = me and status <> 'not_going' and created_at > now() - interval '120 days'
    union all
    select 'post:' || post_id, 2.0, created_at from post_votes where user_id = me and created_at > now() - interval '60 days'
    union all
    select target_type::text || ':' || target_id, 3.0, created_at from comments
     where author_id = me and deleted_at is null and target_type::text in ('event', 'post', 'task') and created_at > now() - interval '60 days'
  ),
  parsed as (
    select split_part(k, ':', 1) typ,
           case when split_part(k, ':', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(k, ':', 2)::uuid end id,
           w * exp(-extract(epoch from now() - at) / 86400.0 / 30.0) w
      from acts where k is not null
  ),
  resolved as (
    select p.typ, p.w,
           case p.typ when 'event' then e.org_id when 'post' then po.org_id when 'org' then p.id end org,
           case p.typ when 'event' then e.host_user_id when 'post' then po.author_id when 'task' then t.poster_id when 'person' then p.id end person
      from parsed p
      left join events e on p.typ = 'event' and e.id = p.id
      left join posts po on p.typ = 'post' and po.id = p.id
      left join tasks t on p.typ = 'task' and t.id = p.id
     where p.id is not null
  ),
  org_w as (
    select org, sum(w) w from (
      select org, w from resolved where org is not null
      union all select org_id, 5.0 from org_follows where user_id = me
      union all select org_id, 8.0 from org_members where user_id = me and status = 'active'
    ) x group by org
  ),
  -- orgs you've had 4+ things from on your screen in the last month and never opened, saved or followed
  ignored as (
    select org, count(*) seen from (
      select coalesce(e.org_id, po.org_id) org
        from feed_seen s
        left join events e on s.item ~ '^event:' and e.id::text = split_part(s.item, ':', 2)
        left join posts po on s.item ~ '^post:' and po.id::text = split_part(s.item, ':', 2)
       where s.user_id = me and s.seen_at > now() - interval '30 days'
    ) x where org is not null and org not in (select org from org_w) group by org having count(*) >= 4
  ),
  person_w as (select person, sum(w) w from resolved where person is not null and person <> me group by person),
  cat_w as (
    select o.category c, sum(r.w) w from resolved r join orgs o on o.id = r.org
     where o.category is not null and o.category <> '' group by 1
  ),
  type_w as (select typ, sum(w) w from resolved where typ in ('event', 'post', 'task') group by typ),

  -- ---------- 2. friends ----------
  fr as (
    select case when requester_id = me then addressee_id else requester_id end f
      from friendships where status = 'accepted' and (requester_id = me or addressee_id = me)
  ),
  fact as (
    select 'event:' || r.event_id k, r.user_id u from event_rsvps r join fr on fr.f = r.user_id
     where r.status <> 'not_going' and r.created_at > now() - interval '7 days'
    union
    select 'post:' || v.post_id, v.user_id from post_votes v join fr on fr.f = v.user_id where v.created_at > now() - interval '7 days'
    union
    select c.target_type::text || ':' || c.target_id, c.author_id from comments c join fr on fr.f = c.author_id
     where c.deleted_at is null and c.target_type::text in ('event', 'post') and c.created_at > now() - interval '7 days'
  ),

  -- ---------- 3. trending at my school ----------
  eng as (
    select props ->> 'item' k, user_id u,
           (case props ->> 'act' when 'share' then 3.0 when 'enlarge' then 1.5 else 1.0 end) * (case when at > now() - interval '6 hours' then 1.5 else 1.0 end) w
      from analytics_events where school_id = sch and name = 'item' and at > now() - interval '24 hours'
       and props ->> 'item' ~ '^(event|post):[0-9a-f-]{36}$' and user_id is not null
    union all
    select 'event:' || r.event_id, r.user_id, 3.0 * (case when r.created_at > now() - interval '6 hours' then 1.5 else 1.0 end)
      from event_rsvps r join events e on e.id = r.event_id
     where e.school_id = sch and r.status <> 'not_going' and r.created_at > now() - interval '24 hours'
    union all
    select 'post:' || v.post_id, v.user_id, 2.0 * (case when v.created_at > now() - interval '6 hours' then 1.5 else 1.0 end)
      from post_votes v join posts p on p.id = v.post_id where p.school_id = sch and v.created_at > now() - interval '24 hours'
    union all
    select c.target_type::text || ':' || c.target_id, c.author_id, 3.0 * (case when c.created_at > now() - interval '6 hours' then 1.5 else 1.0 end)
      from comments c join profiles pr on pr.id = c.author_id
     where pr.school_id = sch and c.deleted_at is null and c.target_type::text in ('event', 'post') and c.created_at > now() - interval '24 hours'
  ),
  -- one person counts for at most 6 points on one thing
  per_user as (select k, u, least(sum(w), 6.0) w from eng group by k, u),
  per_item as (
    select k, count(*)::int people, sum(w) score,
           (select count(*) from feed_seen s where s.item = per_user.k or s.item like per_user.k || ':%') seen
      from per_user group by k having count(*) >= greatest(3, n / 100)
  ),
  ranked as (
    select k, people, score * (0.5 + least(1.0, people::numeric / greatest(seen, people, 1))) s,
           row_number() over (order by score * (0.5 + least(1.0, people::numeric / greatest(seen, people, 1))) desc) rk,
           count(*) over () total
      from per_item
  )
  select jsonb_build_object(
    'orgs',    (select coalesce(jsonb_object_agg(org, round(w::numeric, 2)), '{}') from org_w),
    'ignored', (select coalesce(jsonb_object_agg(org, seen), '{}') from ignored),
    'people',  (select coalesce(jsonb_object_agg(person, round(w::numeric, 2)), '{}') from (select * from person_w order by w desc limit 60) x),
    'cats',    (select coalesce(jsonb_object_agg(c, round(w::numeric, 2)), '{}') from cat_w),
    'types',   (select coalesce(jsonb_object_agg(typ, round(w::numeric, 2)), '{}') from type_w),
    'friends', (select coalesce(jsonb_object_agg(k, c), '{}') from (select k, count(distinct u) c from fact group by k) x),
    -- the top ~15% of what's catching on (at least 3, at most 12), strongest first
    'trending', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'people', people, 'score', round(s, 1)) order by rk), '[]')
                   from ranked where rk <= least(12, greatest(3, ceil(total * 0.15))))
  ) into res;
  return res;
end $$;
revoke all on function public.feed_signals() from public, anon;
grant execute on function public.feed_signals() to authenticated;

-- what you open and search for also shapes the categories you're "into" (used by suggestions across the app):
-- an event or post you opened counts a little toward its org's category
create or replace function public.refresh_interests(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cats jsonb; trm jsonb; st jsonb;
begin
  with w as (
    select o.category c, 3.0 s from public.org_members m join public.orgs o on o.id = m.org_id
      where m.user_id = uid and m.status = 'active'
    union all
    select o.category, (case when r.checked_in_at is not null then 3.0 when r.status = 'going' then 2.0 else 1.0 end)
           * (case when r.created_at > now() - interval '60 days' then 1.0 else 0.5 end)
      from public.event_rsvps r join public.events e on e.id = r.event_id join public.orgs o on o.id = e.org_id
      where r.user_id = uid and r.status <> 'not_going'
    union all
    select lower(i), 4.0 from public.profiles p, unnest(p.interests) i where p.id = uid
    union all
    -- opened, enlarged or shared in the last 60 days
    select o.category, case a.props ->> 'act' when 'share' then 1.0 when 'enlarge' then 0.6 else 0.4 end
      from public.analytics_events a
      left join public.events e on a.props ->> 'item' ~ '^event:' and e.id::text = split_part(a.props ->> 'item', ':', 2)
      left join public.posts p on a.props ->> 'item' ~ '^post:' and p.id::text = split_part(a.props ->> 'item', ':', 2)
      join public.orgs o on o.id = coalesce(e.org_id, p.org_id, case when a.props ->> 'item' ~ '^org:[0-9a-f-]{36}$' then split_part(a.props ->> 'item', ':', 2)::uuid end)
     where a.user_id = uid and a.name = 'item' and a.at > now() - interval '60 days'
  ), t as (select c, round(sum(s)::numeric, 1) s from w where c is not null and c <> '' group by c)
  select coalesce(jsonb_agg(jsonb_build_object('name', c, 'score', s) order by s desc), '[]'::jsonb) into cats
    from (select * from t order by s desc limit 12) x;

  select coalesce(jsonb_agg(jsonb_build_object('q', q, 'count', n) order by n desc), '[]'::jsonb) into trm
    from (select lower(props ->> 'q') q, count(*) n from public.analytics_events
           where user_id = uid and name = 'search' and props ? 'q' and at > now() - interval '90 days'
           group by 1 order by 2 desc limit 15) x;

  select jsonb_build_object(
    'orgs', (select count(*) from public.org_members where user_id = uid and status = 'active'),
    'events', (select count(*) from public.event_rsvps where user_id = uid and status <> 'not_going'),
    'checked_in', (select count(*) from public.event_rsvps where user_id = uid and checked_in_at is not null),
    'active_days', (select count(distinct at::date) from public.analytics_events where user_id = uid and at > now() - interval '30 days')
  ) into st;

  insert into public.interest_profiles (user_id, categories, terms, stats, updated_at) values (uid, cats, trm, st, now())
  on conflict (user_id) do update set categories = excluded.categories, terms = excluded.terms, stats = excluded.stats, updated_at = now();
end $$;
revoke all on function public.refresh_interests(uuid) from public, anon, authenticated;
