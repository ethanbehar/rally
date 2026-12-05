-- How much each person has on rally: friends, close friends, group chats, orgs, orgs they help run, events they're
-- going to or saved, things on their list, people they message. For each: the average, the middle person, and how
-- many people have none, one, a few, several, or lots. Real accounts only.
create or replace function public.analytics_holdings(school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with rp as (
      select p.id from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and p.onboarded and (school is null or p.school_id = school)),
    per as (
      select r.id,
        (select count(*) from friendships f where (f.requester_id = r.id or f.addressee_id = r.id) and f.status = 'accepted') as friends,
        (select count(*) from share_group_members m join share_groups g on g.id = m.group_id where g.owner_id = r.id and g.name = 'close friends') as close_friends,
        (select count(*) from thread_members tm join threads t on t.id = tm.thread_id where tm.user_id = r.id and t.kind = 'group' and t.org_id is null and t.home_id is null) as group_chats,
        (select count(*) from thread_members tm join threads t on t.id = tm.thread_id where tm.user_id = r.id and t.kind = 'dm') as dms,
        (select count(*) from org_members m where m.user_id = r.id and m.status = 'active') as orgs,
        (select count(*) from org_members m where m.user_id = r.id and m.status = 'active' and (m.role <> 'member' or m.title is not null)) as officer,
        (select count(*) from org_follows f where f.user_id = r.id) as follows,
        (select count(*) from event_rsvps e join events ev on ev.id = e.event_id where e.user_id = r.id and e.status = 'going' and ev.starts_at > now()) as going,
        (select count(*) from event_rsvps e join events ev on ev.id = e.event_id where e.user_id = r.id and e.status = 'saved' and ev.starts_at > now()) as saved,
        (select count(*) from bucket_items b where b.user_id = r.id and b.done_at is null) as list_items,
        (select count(distinct v.place_id) from visits v where v.author_id = r.id) as places_been
      from rp r),
    long as (select k, v from per, lateral (values ('friends', friends), ('close friends', close_friends), ('group chats', group_chats), ('people they message', dms),
                                                    ('orgs', orgs), ('orgs they help run', officer), ('orgs they follow', follows), ('events going to', going),
                                                    ('events saved', saved), ('things on their list', list_items), ('places been', places_been)) x(k, v))
  select coalesce(jsonb_agg(jsonb_build_object(
      'k', z.k, 'avg', z.avg, 'median', z.median, 'max', z.mx, 'people', z.n,
      'buckets', jsonb_build_array(z.b0, z.b1, z.b2, z.b5, z.b10)) order by z.ord), '[]'::jsonb) into res
  from (
    select k, min(ord) as ord, count(*)::int as n, round(avg(v), 1) as avg, percentile_cont(0.5) within group (order by v) as median, max(v)::int as mx,
           count(*) filter (where v = 0)::int as b0, count(*) filter (where v = 1)::int as b1, count(*) filter (where v between 2 and 4)::int as b2,
           count(*) filter (where v between 5 and 9)::int as b5, count(*) filter (where v >= 10)::int as b10
      from (select l.k, l.v, array_position(array['friends','close friends','group chats','people they message','orgs','orgs they help run','orgs they follow','events going to','events saved','things on their list','places been'], l.k) as ord from long l) q
     group by k) z;
  return res;
end $$;
revoke all on function public.analytics_holdings(uuid) from public, anon;
grant execute on function public.analytics_holdings(uuid) to authenticated;
