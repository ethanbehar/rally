-- What's trending at a school right now: a few posts and events getting far more attention than usual, so the feed
-- can mark them. The bar is relative (top of the last three days, by attention per hour, newer counts more) and has
-- a floor, so a quiet week doesn't make something "trending" with four upvotes.
create or replace function public.trending_now() returns jsonb language sql stable security definer set search_path = public as $$
  with p as (
    select x.id,
      (select count(*) from post_votes v where v.post_id = x.id) as votes,
      (select count(*) from comments c where c.target_type = 'post' and c.target_id = x.id and c.deleted_at is null) as cmts,
      extract(epoch from now() - x.created_at) / 3600 as hrs
    from posts x where x.school_id = public.my_school() and x.created_at > now() - interval '3 days'
  ), e as (
    select x.id,
      (select count(*) from event_rsvps r where r.event_id = x.id and r.status = 'going' and r.updated_at > now() - interval '3 days') as going,
      (select count(*) from comments c where c.target_type = 'event' and c.target_id = x.id and c.deleted_at is null and c.created_at > now() - interval '3 days') as cmts
    from events x where x.school_id = public.my_school() and x.visibility = 'campus' and x.status in ('scheduled', 'live') and x.starts_at > now() - interval '6 hours'
  )
  select jsonb_build_object(
    'posts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'votes', votes, 'comments', cmts)) from (
        select * from p where votes + 2 * cmts >= 25 order by (votes + 2 * cmts) / power(hrs + 2, 1.3) desc limit 3) a), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'going', going)) from (
        select * from e where going + cmts >= 30 order by going + 2 * cmts desc limit 3) b), '[]'))
$$;
revoke all on function public.trending_now() from anon, public;
grant execute on function public.trending_now() to authenticated;
