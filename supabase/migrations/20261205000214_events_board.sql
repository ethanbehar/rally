-- A second leaderboard: who among your friends went to the most events this month. Counts events this calendar
-- month (east coast time) that have started, at the community on screen, that each person said they were going to
-- or checked in at. Only you and your friends are on it, and only people who went to at least one (you always are).
create or replace function public.events_board() returns jsonb
language sql stable security definer set search_path = public as $$
  with people as (
    select auth.uid() as id
    union select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
      from friendships f where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  ), month as (select date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York' as start),
  counts as (
    select p.id, count(distinct e.id)::int as n
      from people p
      left join event_rsvps r on r.user_id = p.id and (r.status = 'going' or r.checked_in_at is not null)
      left join events e on e.id = r.event_id and e.school_id = public.my_school() and e.status <> 'cancelled'
                        and e.starts_at >= (select start from month) and e.starts_at <= now()
     group by p.id
  ), ranked as (
    select c.id, c.n, rank() over (order by c.n desc) as rank from counts c join profiles pr on pr.id = c.id
     where pr.school_id = public.my_school() and pr.deleted_at is null and not public.is_suspended(c.id) and (c.n > 0 or c.id = auth.uid())
  )
  select jsonb_build_object(
    'month', lower(to_char(now() at time zone 'America/New_York', 'FMMonth')),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'full_name', pr.full_name, 'avatar_path', pr.avatar_path, 'ride', pr.ride, 'n', r.n, 'rank', r.rank, 'me', pr.id = auth.uid()) order by r.rank, pr.full_name)
      from ranked r join profiles pr on pr.id = r.id), '[]'::jsonb))
$$;
revoke execute on function public.events_board() from anon, public;
grant execute on function public.events_board() to authenticated;
