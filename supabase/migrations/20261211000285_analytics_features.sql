-- More analytics for admins and moderators: which features people use (and how that compares with the period
-- before), how events do from people opening them to people turning up, and how healthy each org is.
-- Same rules as the other analytics: admins see every school or one; a moderator only their own; sample schools,
-- deleted accounts and demo people are left out.
create or replace function public.analytics_features(days integer default 30, school uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(days, 1), 120); since timestamptz := now() - make_interval(days => d);
        t_prev timestamptz := now() - make_interval(days => 2 * d); res jsonb;
begin
  if not public.is_admin() then if public.is_mod() then school := public.my_real_school(); else raise exception 'admins and moderators only'; end if; end if;
  with real_people as (
      select p.id, p.school_id from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)),
    acts as (
      select 'messages' k, sender_id u, created_at a from messages where created_at > t_prev and deleted_at is null
      union all select 'asks in chats', asker_id, created_at from chat_asks where created_at > t_prev
      union all select 'asks in chats', user_id, at from chat_ask_answers where at > t_prev
      union all select 'games in chats', started_by, created_at from chat_games where created_at > t_prev
      union all select 'plans', host_id, created_at from plans where created_at > t_prev
      union all select 'plans', user_id, at from plan_people where at > t_prev
      union all select 'going to events', user_id, created_at from event_rsvps where status = 'going' and created_at > t_prev
      union all select 'checking in at events', user_id, checked_in_at from event_rsvps where checked_in_at > t_prev
      union all select 'comments', author_id, created_at from comments where deleted_at is null and created_at > t_prev
      union all select 'polls', user_id, created_at from poll_votes where created_at > t_prev
      union all select 'daily drop', user_id, created_at from drop_answers where created_at > t_prev
      union all select 'drawings', user_id, created_at from drawings where created_at > t_prev
      union all select 'photo of the week', author_id, created_at from potw_entries where created_at > t_prev
      union all select 'photo of the week', voter_id, created_at from potw_ballots where created_at > t_prev
      union all select 'shoutouts', from_id, created_at from shoutouts where created_at > t_prev
      union all select 'challenges', user_id, created_at from challenge_logs where created_at > t_prev
      union all select 'quests', user_id, created_at from quest_marks where created_at > t_prev
      union all select 'egg hunt', user_id, at from hunt_finds where at > t_prev
      union all select 'tasks', poster_id, created_at from tasks where created_at > t_prev
      union all select 'tasks', claimer_id, claimed_at from tasks where claimed_at > t_prev
      union all select 'places', author_id, created_at from visits where created_at > t_prev
      union all select 'study spots', user_id, created_at from study_checkins where created_at > t_prev
      union all select 'deals', user_id, used_on::timestamptz from deal_uses where used_on > t_prev::date
      union all select 'reviews', author_id, created_at from place_reviews where created_at > t_prev
      union all select 'reviews', author_id, created_at from landlord_reviews where created_at > t_prev
      union all select 'market', seller_id, created_at from listings where created_at > t_prev
      union all select 'following orgs', user_id, created_at from org_follows where created_at > t_prev),
    mine as (select a.* from acts a join real_people r on r.id = a.u),
    feats as (
      select k, count(distinct u) filter (where a > since) as people, count(*) filter (where a > since) as n,
             count(distinct u) filter (where a <= since) as before
        from mine group by k),
    evs as (
      select e.id, e.title, e.starts_at, o.name as org,
             (select count(*) from event_rsvps r join real_people p on p.id = r.user_id where r.event_id = e.id and r.status = 'going') as going,
             (select count(*) from event_rsvps r join real_people p on p.id = r.user_id where r.event_id = e.id and r.status = 'saved') as saved,
             (select count(*) from event_rsvps r join real_people p on p.id = r.user_id where r.event_id = e.id and r.checked_in_at is not null) as came,
             (select count(distinct x.user_id) from analytics_events x join real_people p on p.id = x.user_id
               where x.name = 'item' and x.props ->> 'item' = 'event:' || e.id and x.props ->> 'act' = 'open' and x.at > since - interval '14 days') as opened,
             exists (select 1 from event_checkins c where c.event_id = e.id) as had_checkin
        from events e left join orgs o on o.id = e.org_id
       where e.starts_at > since and e.starts_at < now() + interval '7 days' and e.status = 'scheduled'
         and (school is null or e.school_id = school)
         and e.school_id in (select id from schools where not hidden)),
    org_rows as (
      select o.id, o.name,
             (select count(*) from org_members m join real_people p on p.id = m.user_id where m.org_id = o.id and m.status = 'active') as members,
             (select count(*) from org_members m join real_people p on p.id = m.user_id where m.org_id = o.id and m.status = 'active' and m.joined_at > since) as joined,
             (select count(distinct m.user_id) from org_members m join analytics_events x on x.user_id = m.user_id and x.at > since
               join real_people p on p.id = m.user_id where m.org_id = o.id and m.status = 'active') as active,
             (select count(*) from events e where e.org_id = o.id and e.starts_at > since and e.starts_at < now() + interval '30 days' and e.status = 'scheduled') as events,
             (select max(e.starts_at) from events e where e.org_id = o.id and e.starts_at < now() and e.status = 'scheduled') as last_event
        from orgs o join schools s on s.id = o.school_id
       where o.status = 'active' and not o.unclaimed and not s.hidden and (school is null or o.school_id = school))
  select jsonb_build_object(
    'features', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'people', people, 'n', n, 'before', before) order by people desc, n desc), '[]'::jsonb) from feats where people > 0 or before > 0),
    'events', jsonb_build_object(
       'count', (select count(*) from evs where starts_at <= now()),
       'upcoming', (select count(*) from evs where starts_at > now()),
       'opened', (select coalesce(sum(opened), 0) from evs), 'saved', (select coalesce(sum(saved), 0) from evs),
       'going', (select coalesce(sum(going), 0) from evs),
       'came', (select coalesce(sum(came), 0) from evs where had_checkin),
       'going_checked', (select coalesce(sum(going), 0) from evs where had_checkin and starts_at <= now()),
       'top', (select coalesce(jsonb_agg(t order by t.going desc, t.opened desc), '[]'::jsonb) from (
          select id, title, org, starts_at, going, saved, opened, case when had_checkin and starts_at <= now() then came end as came
            from evs order by going desc, opened desc limit 10) t)),
    'orgs', jsonb_build_object(
       'count', (select count(*) from org_rows where members >= 3),
       'active_pct', (select round(100.0 * sum(active) / nullif(sum(members), 0)) from org_rows where members >= 3),
       'top', (select coalesce(jsonb_agg(t order by t.pct desc nulls last, t.members desc), '[]'::jsonb) from (
          select id, name, members, joined, events, round(100.0 * active / nullif(members, 0)) as pct from org_rows where members >= 3
           order by round(100.0 * active / nullif(members, 0)) desc nulls last, members desc limit 12) t),
       'quiet', (select coalesce(jsonb_agg(t order by t.members desc), '[]'::jsonb) from (
          select id, name, members, last_event from org_rows
           where members >= 5 and events = 0 and (last_event is null or last_event < now() - interval '30 days')
           order by members desc limit 10) t),
       'quiet_count', (select count(*) from org_rows where members >= 5 and events = 0 and (last_event is null or last_event < now() - interval '30 days')))
  ) into res;
  return res;
end $$;
revoke all on function public.analytics_features(integer, uuid) from public, anon;
grant execute on function public.analytics_features(integer, uuid) to authenticated, service_role;
