-- More on what people respond to:
--   "how was it" cards (the geese after an event): how many answered or skipped, how they answered, and which
--      events and which kinds of org's events people loved most
--   posts by kind: how many, and the average reactions and comments each gets; the reactions people use most
--   shares: how often people tap share, and on which part of the app
--   daily drop by kind: typed, 1 to 10, or pick one, and how many answer each kind
--   photo of the week by theme: entries and voters for each week's theme (the theme is now kept with each entry)
alter table public.potw_entries add column if not exists theme text;
create or replace function public.potw_keep_theme() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.theme is null then select potw_theme into new.theme from schools where id = new.school_id; end if;
  return new;
end $$;
drop trigger if exists potw_keep_theme on public.potw_entries;
create trigger potw_keep_theme before insert on public.potw_entries for each row execute function public.potw_keep_theme();

create or replace function public.content_reactions(days int default 30, school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s uuid; since timestamptz := now() - make_interval(days => greatest(1, least(days, 365))); res jsonb;
begin
  if public.is_admin() then s := school;
  elsif public.is_mod() then s := public.my_school();
  else raise exception 'admins and moderators only';
  end if;
  with rp as (select p.id from profiles p join schools sc on sc.id = p.school_id where not sc.hidden and p.school_email not like 'demo.%' and (s is null or p.school_id = s)),
    fb as (select f.*, e.title, e.org_id from event_feedback f join rp on rp.id = f.user_id join events e on e.id = f.event_id where f.created_at > since)
  select jsonb_build_object(
    'feedback', jsonb_build_object(
      'answered', (select count(*) from fb where score > 0), 'skipped', (select count(*) from fb where score = 0),
      'loved', (select count(*) from fb where score = 3), 'ok', (select count(*) from fb where score = 2), 'not', (select count(*) from fb where score = 1),
      'events', (select coalesce(jsonb_agg(x order by x.loved_pct desc, x.n desc), '[]'::jsonb) from (
          select event_id as id, min(title) as title, count(*)::int as n, round(100.0 * count(*) filter (where score = 3) / count(*))::int as loved_pct
            from fb where score > 0 group by event_id having count(*) >= 2 order by loved_pct desc, n desc limit 8) x),
      'kinds', (select coalesce(jsonb_agg(x order by x.loved_pct desc), '[]'::jsonb) from (
          select coalesce(o.category, 'no org') as k, count(*)::int as n, round(100.0 * count(*) filter (where score = 3) / count(*))::int as loved_pct
            from fb left join orgs o on o.id = fb.org_id where score > 0 group by 1) x)),
    'posts', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select p.kind::text as k, count(*)::int as n,
               round(avg((select count(*) from post_reactions r where r.post_id = p.id)), 1) as reactions,
               round(avg((select count(*) from comments c where c.target_type = 'post' and c.target_id = p.id and c.deleted_at is null)), 1) as comments
          from posts p join schools sc on sc.id = p.school_id where p.created_at > since and p.deleted_at is null and not sc.hidden and (s is null or p.school_id = s) group by 1) x),
    'emoji', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select r.emoji as k, count(*)::int as n from post_reactions r join rp on rp.id = r.user_id where r.created_at > since group by 1 order by 2 desc limit 8) x),
    'shares', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select public.feature_of(e.screen) as k, count(*)::int as n, count(distinct e.user_id)::int as people
          from analytics_events e join rp on rp.id = e.user_id where e.name = 'tap' and e.at > since and (e.props ->> 'label') ilike '%share%' group by 1 order by 2 desc limit 8) x),
    'drop_kinds', (select coalesce(jsonb_agg(x order by x.avg desc), '[]'::jsonb) from (
        select dd.kind as k, count(*)::int as days, round(avg((select count(*) from drop_answers a join rp on rp.id = a.user_id where a.day = dd.day)), 1) as avg
          from drop_days dd where dd.day > since::date group by 1) x),
    'potw_themes', (select coalesce(jsonb_agg(x order by x.voters desc), '[]'::jsonb) from (
        select coalesce(e.theme, 'anything on campus') as k, count(distinct e.id)::int as entries,
               (select count(distinct b.voter_id) from potw_ballots b join potw_entries x2 on x2.id = b.winner_id where coalesce(x2.theme, 'anything on campus') = coalesce(e.theme, 'anything on campus') and x2.week >= since::date - 7 and (s is null or x2.school_id = s))::int as voters
          from potw_entries e join schools sc on sc.id = e.school_id where e.week >= since::date - 7 and not sc.hidden and (s is null or e.school_id = s) group by 1) x)
  ) into res;
  return res;
end $$;
revoke all on function public.content_reactions(int, uuid) from public, anon;
grant execute on function public.content_reactions(int, uuid) to authenticated;
