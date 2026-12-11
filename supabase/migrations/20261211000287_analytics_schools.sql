-- Every school side by side, for admins: how many people, how many came this period (and the period before), how
-- many came back in their second week, and what's happening there (events, turnout, active orgs). Sample schools,
-- deleted accounts and demo people are left out, as in the other analytics.
create or replace function public.analytics_schools(days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d int := least(greatest(days, 1), 120); since timestamptz := now() - make_interval(days => d);
        t_prev timestamptz := now() - make_interval(days => 2 * d); res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with real_people as (
      select p.id, p.school_id, p.created_at from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%'),
    seen as (
      select a.user_id, a.at from analytics_events a join real_people r on r.id = a.user_id where a.at > least(t_prev, now() - interval '60 days')),
    per as (
      select s.id, s.name, coalesce(s.short_name, s.name) as short,
        (select count(*) from real_people r where r.school_id = s.id) as people,
        (select count(*) from real_people r where r.school_id = s.id and r.created_at > since) as new,
        (select count(distinct x.user_id) from seen x join real_people r on r.id = x.user_id where r.school_id = s.id and x.at > since) as active,
        (select count(distinct x.user_id) from seen x join real_people r on r.id = x.user_id where r.school_id = s.id and x.at > t_prev and x.at <= since) as active_before,
        (select round(100.0 * count(*) filter (where exists (select 1 from seen x where x.user_id = r.id
                  and x.at >= r.created_at + interval '7 days' and x.at < r.created_at + interval '14 days')) / nullif(count(*), 0))
           from real_people r where r.school_id = s.id and r.created_at between now() - interval '60 days' and now() - interval '14 days') as back_w2,
        (select count(*) from events e where e.school_id = s.id and e.starts_at > since and e.starts_at < now()) as events,
        (select count(*) from event_rsvps v join events e on e.id = v.event_id join real_people r on r.id = v.user_id
          where e.school_id = s.id and e.starts_at > since and e.starts_at < now() and v.status = 'going') as going,
        (select count(*) from event_rsvps v join events e on e.id = v.event_id join real_people r on r.id = v.user_id
          where e.school_id = s.id and e.starts_at > since and e.starts_at < now() and v.checked_in_at is not null) as came,
        (select count(distinct e.org_id) from events e where e.school_id = s.id and e.org_id is not null and e.starts_at > since) as active_orgs,
        (select count(*) from orgs o where o.school_id = s.id) as orgs
      from schools s where not s.hidden)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'short', short, 'people', people, 'new', new,
           'active', active, 'active_before', active_before, 'back_w2', back_w2, 'events', events, 'going', going,
           'came', came, 'active_orgs', active_orgs, 'orgs', orgs) order by active desc, people desc), '[]'::jsonb)
    into res from per where people > 0;
  return res;
end $$;
revoke all on function public.analytics_schools(integer) from public, anon;
grant execute on function public.analytics_schools(integer) to authenticated;
