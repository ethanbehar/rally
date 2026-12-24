-- "this week at your school": how many people, orgs, events and posts are new in the last seven days, with a few of
-- the newest people's faces, so a small campus can see itself growing. One card on home; no names in a list, no totals.
create or replace function public.school_pulse() returns jsonb language sql stable security definer set search_path = public as $$
  with s as (select public.my_school() as id), wk as (select now() - interval '7 days' as t)
  select jsonb_build_object(
    'members', (select count(*) from profiles p, s where p.school_id = s.id and p.deleted_at is null and p.school_email not like 'demo.%'),
    'people', (select count(*) from profiles p, s, wk where p.school_id = s.id and p.deleted_at is null and p.created_at > wk.t and p.id <> auth.uid() and p.school_email not like 'demo.%'),
    'orgs', (select count(*) from orgs o, s, wk where o.school_id = s.id and o.status = 'active' and o.listed and o.slug not like 'demo-%'
               and coalesce(o.claimed_at, case when o.unclaimed then null else o.created_at end) > wk.t),
    'events', (select count(*) from events e, s, wk where e.school_id = s.id and e.status = 'scheduled' and e.created_at > wk.t and e.starts_at > now()),
    'posts', (select count(*) from posts p, s, wk where p.school_id = s.id and p.deleted_at is null and p.created_at > wk.t and p.kind <> 'new_org'),
    'faces', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', split_part(f.full_name, ' ', 1), 'avatar_path', f.avatar_path)), '[]'::jsonb) from (
        select p.id, p.full_name, p.avatar_path from profiles p, s, wk
        where p.school_id = s.id and p.deleted_at is null and p.created_at > wk.t and p.id <> auth.uid() and p.school_email not like 'demo.%' and coalesce(p.onboarded, true)
          and not public.is_blocked_between(auth.uid(), p.id)
        order by p.created_at desc limit 5) f)) $$;
grant execute on function public.school_pulse() to authenticated;
