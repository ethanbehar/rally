-- Chat folders (your own grouping of chats) and "wrapped", a look back at your year on Rally.

alter table public.thread_members add column folder text check (folder is null or char_length(folder) between 1 and 24);

create or replace function public.my_wrapped() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  yr as (select date_trunc('year', now()) as start),
  went as (
    select e.id, e.org_id, r.checked_in_at from public.event_rsvps r join public.events e on e.id = r.event_id, me, yr
     where r.user_id = me.id and r.status = 'going' and e.starts_at >= yr.start and e.starts_at < now()),
  top_org as (
    select o.name, count(*) as n from went w join public.orgs o on o.id = w.org_id group by o.name order by n desc, o.name limit 1)
  select jsonb_build_object(
    'year', extract(year from now())::int,
    'events', (select count(*) from went),
    'checked_in', (select count(*) from went where checked_in_at is not null),
    'hosted', (select count(*) from public.events e, me, yr where e.created_by = me.id and e.starts_at >= yr.start and e.starts_at < now()),
    'tasks_done', (select count(*) from public.tasks t, me, yr where t.claimer_id = me.id and t.status = 'completed' and t.created_at >= yr.start),
    'tasks_posted', (select count(*) from public.tasks t, me, yr where t.poster_id = me.id and t.status = 'completed' and t.created_at >= yr.start),
    'earned_cents', (select coalesce(sum(l.amount_cents), 0) from public.ledger_entries l, me, yr where l.user_id = me.id and l.kind = 'task_earning' and l.created_at >= yr.start),
    'messages', (select count(*) from public.messages m, me, yr where m.sender_id = me.id and m.created_at >= yr.start and m.deleted_at is null),
    'friends', (select count(*) from public.friendships f, me where f.status = 'accepted' and me.id in (f.requester_id, f.addressee_id)),
    'orgs', (select count(*) from public.org_members m, me where m.user_id = me.id and m.status = 'active'),
    'pins', (select count(*) from public.pins p, me, yr where p.author_id = me.id and p.created_at >= yr.start),
    'top_org', (select name from top_org),
    'top_org_events', (select n from top_org))
$$;
grant execute on function public.my_wrapped() to authenticated;
