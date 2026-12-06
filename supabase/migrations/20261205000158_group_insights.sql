-- Numbers on small groups, for rally's team and a school's moderators. Two kinds:
--   groups       the small spaces students start (orgs marked student_group), listed or invite-only, often made
--                from a group chat
--   group chats  plain chats between friends
-- Sample people and the hidden sample campus never count.

create or replace function public.group_insights(days int default 30, school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s uuid; since timestamptz := now() - make_interval(days => greatest(1, least(days, 365))); res jsonb;
begin
  if public.is_admin() then s := school;
  elsif public.is_mod() then s := public.my_school();
  else raise exception 'admins and moderators only';
  end if;
  with rp as (select p.id from profiles p join schools sc on sc.id = p.school_id where not sc.hidden and p.school_email not like 'demo.%' and p.deleted_at is null and (s is null or p.school_id = s)),
    g as (select o.* from orgs o join schools sc on sc.id = o.school_id where o.student_group and not sc.hidden and o.status <> 'suspended' and (s is null or o.school_id = s)),
    gm as (select m.org_id, m.user_id, m.joined_at from org_members m join g on g.id = m.org_id join rp on rp.id = m.user_id where m.status = 'active'),
    gt as (select t.id, t.org_id, t.created_at from threads t join g on g.id = t.org_id),
    gmsg as (select gt.org_id, msg.sender_id, msg.created_at from messages msg join gt on gt.id = msg.thread_id join rp on rp.id = msg.sender_id where msg.kind <> 'system' and msg.created_at > since),
    sizes as (select g.id, (select count(*) from gm where gm.org_id = g.id) as n from g),
    ch as (select t.id, t.created_at from threads t where t.kind = 'group' and t.class_year is null and (s is null or t.school_id = s)
             and exists (select 1 from thread_members tm join rp on rp.id = tm.user_id where tm.thread_id = t.id)),
    chmsg as (select msg.thread_id, msg.sender_id, msg.created_at from messages msg join ch on ch.id = msg.thread_id join rp on rp.id = msg.sender_id where msg.kind <> 'system' and msg.created_at > since),
    talkers as (select distinct sender_id from messages msg join rp on rp.id = msg.sender_id where msg.created_at > since)
  select jsonb_build_object(
    'groups', jsonb_build_object(
      'total', (select count(*) from g),
      'new', (select count(*) from g where created_at > since),
      'from_chat', (select count(*) from g where created_at > since and exists (select 1 from gt where gt.org_id = g.id and gt.created_at < g.created_at - interval '1 minute')),
      'listed', (select count(*) from g where listed),
      'invite_only', (select count(*) from g where not listed),
      'avg_size', (select round(avg(n), 1) from sizes),
      'median_size', (select percentile_cont(0.5) within group (order by n) from sizes),
      'sizes', jsonb_build_object('2-3', (select count(*) from sizes where n between 2 and 3), '4-8', (select count(*) from sizes where n between 4 and 8),
                                  '9-20', (select count(*) from sizes where n between 9 and 20), '21+', (select count(*) from sizes where n > 20), 'just one', (select count(*) from sizes where n <= 1)),
      'active_week', (select count(distinct org_id) from gmsg where created_at > now() - interval '7 days'),
      'quiet_2wk', (select count(*) from g where created_at < now() - interval '14 days'
                      and not exists (select 1 from gt join messages msg on msg.thread_id = gt.id where gt.org_id = g.id and msg.kind <> 'system' and msg.created_at > now() - interval '14 days')),
      'messages', (select count(*) from gmsg),
      'msgs_per_active_week', (select round(count(*)::numeric / nullif(count(distinct org_id), 0), 1) from gmsg where created_at > now() - interval '7 days'),
      'joins', (select count(*) from gm where joined_at > since and not exists (select 1 from g where g.id = gm.org_id and g.created_by = gm.user_id)),
      'events', (select count(*) from events e join g on g.id = e.org_id where e.created_at > since),
      'people_in_one', (select count(distinct user_id) from gm),
      'talkers_in_one_pct', (select round(100.0 * count(*) filter (where exists (select 1 from gm where gm.user_id = talkers.sender_id)) / nullif(count(*), 0)) from talkers),
      'top', (select coalesce(jsonb_agg(x order by x.msgs desc), '[]'::jsonb) from (
                select g.id, g.name, g.listed, (select count(*) from gm where gm.org_id = g.id) as members, count(gmsg.*) as msgs
                  from g join gmsg on gmsg.org_id = g.id group by g.id, g.name, g.listed order by count(gmsg.*) desc limit 8) x)),
    'chats', jsonb_build_object(
      'total', (select count(*) from ch),
      'new', (select count(*) from ch where created_at > since),
      'avg_size', (select round(avg((select count(*) from thread_members tm where tm.thread_id = ch.id)), 1) from ch),
      'active_week', (select count(distinct thread_id) from chmsg where created_at > now() - interval '7 days'),
      'messages', (select count(*) from chmsg),
      'turned_into_groups', (select count(*) from g where exists (select 1 from gt where gt.org_id = g.id and gt.created_at < g.created_at - interval '1 minute')))
  ) into res;
  return res;
end $$;
revoke all on function public.group_insights(int, uuid) from public, anon;
grant execute on function public.group_insights(int, uuid) to authenticated;
