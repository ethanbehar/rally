-- Everything the profile preview shows besides the profile itself: what you have in common with this person,
-- their track record on tasks, how fast they usually answer, events you both went to, and the roles they hold.
create or replace function public.profile_peek(uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); r jsonb;
begin
  if uid is null or public.is_blocked_between(me, uid) then return '{}'::jsonb; end if;
  with fr as (
    select case when requester_id = me then addressee_id else requester_id end as id from public.friendships
     where status = 'accepted' and me in (requester_id, addressee_id)
  ), their as (
    select case when requester_id = uid then addressee_id else requester_id end as id from public.friendships
     where status = 'accepted' and uid in (requester_id, addressee_id)
  ), close as (
    select distinct m.user_id from public.share_groups g join public.share_group_members m on m.group_id = g.id where g.owner_id = me
  ), replies as (
    -- for each message someone sent them in a 1:1 chat, how long until they wrote back
    select extract(epoch from (select min(b.created_at) from public.messages b where b.thread_id = a.thread_id and b.sender_id = uid and b.created_at > a.created_at) - a.created_at) / 60 as mins
      from public.messages a join public.threads t on t.id = a.thread_id and t.kind = 'dm'
     where a.sender_id <> uid and a.sender_id is not null and exists (select 1 from public.thread_members tm where tm.thread_id = a.thread_id and tm.user_id = uid)
       and a.created_at > now() - interval '60 days'
     order by a.created_at desc limit 80
  )
  select jsonb_build_object(
    'friends', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path,
        'close', p.id in (select user_id from close),
        'active_at', (select updated_at from public.user_locations l where l.user_id = p.id)) order by (p.id in (select user_id from close)) desc, p.full_name)
      from public.profiles p where p.id in (select id from fr) and p.id in (select id from their) and p.id <> uid), '[]'::jsonb),
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'logo_path', o.logo_path, 'color', o.color, 'title', theirs.title, 'role', theirs.role,
        'members', (select count(*) from public.org_members x where x.org_id = o.id and x.status = 'active')) order by o.name)
      from public.orgs o join public.org_members mine on mine.org_id = o.id and mine.user_id = me and mine.status = 'active'
      join public.org_members theirs on theirs.org_id = o.id and theirs.user_id = uid and theirs.status = 'active'
      where me <> uid), '[]'::jsonb),
    'classes', coalesce((select jsonb_agg(distinct a.title) from public.class_blocks a join public.class_blocks b on lower(b.title) = lower(a.title) and b.user_id = uid where a.user_id = me and me <> uid), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'cover_path', e.cover_path, 'starts_at', e.starts_at) order by e.starts_at desc)
      from (select e.* from public.events e
              join public.event_rsvps a on a.event_id = e.id and a.user_id = me and a.status = 'going'
              join public.event_rsvps b on b.event_id = e.id and b.user_id = uid and b.status = 'going'
             where me <> uid order by e.starts_at desc limit 8) e), '[]'::jsonb),
    'tasks', (select count(*) from public.tasks where claimer_id = uid and status = 'completed'),
    'would_again', (select round(100.0 * avg(case when would_again then 1 else 0 end)) from public.task_ratings where ratee_id = uid),
    'reply_mins', (select percentile_cont(0.5) within group (order by mins) from replies where mins is not null having count(mins) >= 3),
    'positions', coalesce((select jsonb_agg(jsonb_build_object('org_id', o.id, 'name', o.name, 'logo_path', o.logo_path, 'color', o.color, 'title', coalesce(m.title, m.role::text)) order by o.name)
      from public.org_members m join public.orgs o on o.id = m.org_id and o.status = 'active'
      where m.user_id = uid and m.status = 'active' and (m.role in ('owner', 'officer') or m.title is not null)), '[]'::jsonb)
  ) into r;
  return r;
end $$;
grant execute on function public.profile_peek(uuid) to authenticated;
