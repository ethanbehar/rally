-- RPI starts as a blank slate: its building hours and its deals are cleared so each one can be put back by hand once
-- it has been checked. Nothing is lost: every RPI hours row the sample campus (Rally University) doesn't already have
-- is copied there first, and the sample campus keeps its own deals.
do $$
declare rpi uuid; demo uuid;
begin
  perform set_config('rally.bypass', 'on', true);
  select id into rpi from public.schools where name = 'Rensselaer Polytechnic Institute';
  select id into demo from public.schools where name = 'Rally University';
  if rpi is null then return; end if;
  if demo is not null then
    insert into public.campus_hours (school_id, name, kind, building, days, open_min, close_min, note, created_by)
    select demo, h.name, h.kind, h.building, h.days, h.open_min, h.close_min, h.note, h.created_by
    from public.campus_hours h
    where h.school_id = rpi
      and not exists (select 1 from public.campus_hours d where d.school_id = demo and lower(d.name) = lower(h.name) and d.days = h.days);
  end if;
  delete from public.campus_hours where school_id = rpi;
  delete from public.deals where school_id = rpi;
end $$;

-- People you might know, through the friends you already have: everyone at your school who is a friend of one of
-- your friends and has no friendship (or request, or block) with you. `via` is which of your friends know them, so
-- the app can weigh a friend-of-a-close-friend above a friend-of-someone-you-never-talk-to.
create or replace function public.friends_of_friends()
returns table (id uuid, via uuid[])
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id, (select school_id from profiles where id = auth.uid()) as school),
  mine as (
    select case when f.requester_id = me.id then f.addressee_id else f.requester_id end as id
    from friendships f, me where f.status = 'accepted' and me.id in (f.requester_id, f.addressee_id)
  ),
  theirs as (
    select case when f.requester_id = m.id then f.addressee_id else f.requester_id end as id, m.id as via
    from friendships f join mine m on m.id in (f.requester_id, f.addressee_id) where f.status = 'accepted'
  )
  select t.id, array_agg(distinct t.via)
  from theirs t cross join me join profiles p on p.id = t.id
  where p.school_id = me.school and t.id <> me.id
    and not exists (select 1 from friendships f where (f.requester_id = me.id and f.addressee_id = t.id) or (f.requester_id = t.id and f.addressee_id = me.id))
    and not exists (select 1 from blocks b where (b.blocker_id = me.id and b.blocked_id = t.id) or (b.blocker_id = t.id and b.blocked_id = me.id))
  group by t.id
  order by count(distinct t.via) desc
  limit 60;
$$;
revoke all on function public.friends_of_friends() from public, anon;
grant execute on function public.friends_of_friends() to authenticated;
