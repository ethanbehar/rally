-- Most active orgs this month: a board for clubs (and a greek one, same board filtered) that ranks on what's good for
-- campus: events actually held, people who checked in at them, and new members. It resets each month so a new club
-- can win, money never counts, and it stays hidden at a school until there are enough active orgs to compete.
alter table public.school_milestones drop constraint if exists school_milestones_kind_check;
alter table public.school_milestones add constraint school_milestones_kind_check check (kind in ('members', 'active', 'orgs'));

create or replace function public.school_count(s uuid, kind_ text) returns int
language sql stable security definer set search_path = public as $$
  select case
    when kind_ = 'active' then (select count(distinct user_id) from analytics_events where school_id = s and user_id is not null and at > now() - interval '7 days')
    -- an org counts once it's running and has a few people in it
    when kind_ = 'orgs' then (select count(*) from orgs o where o.school_id = s and o.status = 'active' and not coalesce(o.unclaimed, false) and not coalesce(o.is_rally, false)
                               and (select count(*) from org_members m where m.org_id = o.id and m.status = 'active') >= 3)
    else (select count(*) from profiles where school_id = s) end::int
$$;
revoke execute on function public.school_count(uuid, text) from anon, public, authenticated;

insert into public.school_milestones (key, label, kind, goal, unlocks, note, position) values
  ('orgs10', '10 active orgs', 'orgs', 10, 'orgboard', 'the "most active this month" board for orgs turns on', 6)
on conflict (key) do nothing;

/** This month's board at my school. `greek_` true for houses only, false for everything else, null for all. */
create or replace function public.org_board(greek_ boolean default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with m0 as (select date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York' as t),
  o as (
    select o.id, o.name, o.logo_path, o.color, o.category, (o.kind = 'greek' or o.category = 'greek') as greek
    from orgs o where o.school_id = public.my_school() and o.status = 'active' and not coalesce(o.unclaimed, false) and not coalesce(o.is_rally, false) and coalesce(o.listed, true)
  ),
  s as (
    select o.*,
      (select count(*) from events e, m0 where e.org_id = o.id and e.starts_at >= m0.t and e.starts_at <= now() and e.status <> 'cancelled') as events,
      (select count(*) from event_rsvps c join events e on e.id = c.event_id, m0 where e.org_id = o.id and e.starts_at >= m0.t and c.checked_in_at is not null) as checkins,
      (select count(*) from org_members mm, m0 where mm.org_id = o.id and mm.status = 'active' and mm.joined_at >= m0.t) as joined,
      (select count(*) from org_members mm where mm.org_id = o.id and mm.status = 'active') as members
    from o where greek_ is null or o.greek = greek_
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'logo_path', logo_path, 'color', color, 'category', category, 'greek', greek,
      'events', events, 'checkins', checkins, 'joined', joined, 'members', members, 'score', events * 5 + checkins + joined * 2)
    order by events * 5 + checkins + joined * 2 desc, members desc, name), '[]'::jsonb)
  from (select * from s order by events * 5 + checkins + joined * 2 desc, members desc, name limit 25) t
$$;
revoke execute on function public.org_board(boolean) from anon, public;
grant execute on function public.org_board(boolean) to authenticated;
