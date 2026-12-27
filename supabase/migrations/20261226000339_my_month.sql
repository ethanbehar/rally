-- What you did this calendar month, for the share sticker ("5 events, 2 quests"): events you went to that have already
-- happened, and things you finished (a thing to do, a tradition, a challenge). Only ever your own numbers.
create or replace function public.my_month() returns jsonb language sql stable security definer set search_path = public as $$
  with m as (select date_trunc('month', now()) as t)
  select jsonb_build_object(
    'events', (select count(*) from event_rsvps r join events e on e.id = r.event_id, m
               where r.user_id = auth.uid() and r.status = 'going' and e.starts_at >= m.t and e.starts_at < now() and e.status = 'scheduled'),
    'quests', (select count(*) from visits v, m where v.author_id = auth.uid() and v.thing_id is not null and v.created_at >= m.t)
            + (select count(*) from tradition_done d, m where d.user_id = auth.uid() and d.at >= m.t)
            + (select count(*) from challenge_members c, m where c.user_id = auth.uid() and c.done_at >= m.t))
$$;
revoke all on function public.my_month() from anon, public;
grant execute on function public.my_month() to authenticated;
