-- Your history shows everything you've done, not only events, tasks and posts (Jan 2): comments, drawings and daily drops, photos, places,
-- what you've sent the rally team, and for moderators what they did as one. Every row is the signed-in person's own.
create or replace function public.my_history(kind text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); r jsonb;
begin
  if me is null then raise exception 'sign in first'; end if;
  if kind = 'comments' then
    select jsonb_agg(to_jsonb(x) order by x.at desc) into r from (
      select c.id::text as id, c.body as title, c.created_at as at,
        case c.target_type::text when 'post' then coalesce((select coalesce(nullif(p.title, ''), left(p.body, 60)) from posts p where p.id = c.target_id and p.deleted_at is null), 'a post')
          when 'event' then coalesce((select e.title from events e where e.id = c.target_id), 'an event') when 'task' then coalesce((select t.title from tasks t where t.id = c.target_id), 'a task')
          when 'drop' then 'daily drop' when 'wish' then coalesce((select w.title from wishes w where w.id = c.target_id), 'a wish') else replace(c.target_type::text, '_', ' ') end as said,
        case c.target_type::text when 'post' then '/post/' || c.target_id when 'event' then '/event/' || c.target_id when 'task' then '/task/' || c.target_id when 'wish' then '/wish/' || c.target_id end as link
      from comments c where c.author_id = me and c.deleted_at is null order by c.created_at desc limit 80) x;
  elsif kind = 'drawn' then
    select jsonb_agg(to_jsonb(x) order by x.at desc) into r from (
      (select 'd' || d.id as id, case when d.week_id is null then 'your wall mark' else coalesce((select w.prompt from draw_weeks w where w.id = d.week_id), 'a drawing') end as title,
         case d.status when 'pending' then 'being checked' when 'removed' then 'taken down' end as said, d.created_at as at, case when d.week_id is null then '/wall' else '/draw' end as link, d.strokes, d.sticker, d.color, null::text as words
         from drawings d where d.user_id = me order by d.created_at desc limit 60)
      union all
      (select 'a' || a.id, coalesce((select s.body from drop_school_days s join profiles p on p.school_id = s.school_id where p.id = me and s.day = a.day), (select dd.body from drop_days dd where dd.day = a.day), 'daily drop'),
         null, a.created_at, null, null, null, null, a.body from drop_answers a where a.user_id = me order by a.created_at desc limit 80)
      union all
      (select 's' || s.id, 'a shoutout to ' || s.to_name, case when s.removed then 'taken down' end, s.created_at, '/shoutouts', null, null, null, s.body from shoutouts s where s.from_id = me order by s.created_at desc limit 40)) x;
  elsif kind = 'photos' then
    select jsonb_agg(to_jsonb(x) order by x.at desc) into r from (
      (select 'p' || e.id as id, coalesce(nullif(e.theme, ''), 'photo of the week') as title, case when e.removed_at is not null then 'taken down' when e.chosen then 'photo of the week, picked' else 'photo of the week' end as said, e.created_at as at, null::text as link, e.image_path as pic from potw_entries e where e.author_id = me order by e.created_at desc limit 60)
      union all
      (select 'm' || f.id, coalesce(nullif(f.caption, ''), (select m.title from moments m where m.id = f.moment_id), 'a moment'), case when f.removed then 'taken down' else 'moment' end, f.created_at, '/moment/' || f.moment_id, f.image_path from moment_photos f where f.user_id = me order by f.created_at desc limit 60)) x;
  elsif kind = 'places' then
    select jsonb_agg(to_jsonb(x) order by x.at desc) into r from (
      (select 'v' || v.id as id, v.place as title, coalesce(nullif(v.caption, ''), nullif(v.activity, ''), 'been there') as said, v.created_at as at, null::text as link, v.image_path as pic from visits v where v.author_id = me order by v.created_at desc limit 60)
      union all
      (select 'q' || k.quest_id || k.place_id, coalesce((select p.name from places p where p.id = k.place_id), 'a stop'), coalesce((select q.title from quests q where q.id = k.quest_id), 'quest') || coalesce(', ' || k.score || ' of 10', ''), k.created_at, '/quest/' || k.quest_id, null from quest_marks k where k.user_id = me order by k.created_at desc limit 60)
      union all
      (select 't' || d.tradition_id, coalesce((select t.title from traditions t where t.id = d.tradition_id), 'a tradition'), 'tradition', d.at, '/traditions', null from tradition_done d where d.user_id = me order by d.at desc limit 40)
      union all
      (select 'e' || row_number() over (order by g.at), 'found an egg', null, g.at, null, null from eggs_found g where g.user_id = me order by g.at desc limit 40)) x;
  elsif kind = 'sent' then
    select jsonb_agg(to_jsonb(x) order by x.at desc) into r from (
      (select 'i' || i.id as id, i.label as title, case i.status when 'pending' then 'idea, waiting' else 'idea, ' || i.status end as said, i.created_at as at, null::text as link from idea_suggestions i where i.user_id = me order by i.created_at desc limit 40)
      union all
      (select 'r' || p.id, 'reported a ' || replace(p.target_type::text, '_', ' '), replace(p.reason::text, '_', ' ') || case when p.resolved_at is null then ', waiting' else ', looked at' end, p.created_at, null from reports p where p.reporter_id = me order by p.created_at desc limit 40)) x;
  elsif kind = 'mod' then
    if public.my_role() is distinct from 'admin' and public.my_role() is distinct from 'mod' then raise exception 'mods only'; end if;
    select jsonb_agg(to_jsonb(x) order by x.at desc) into r from (select 'l' || l.id as id, coalesce(nullif(l.summary, ''), replace(l.tbl, '_', ' ')) as title, case upper(l.op) when 'INSERT' then 'added' when 'DELETE' then 'removed' else 'changed' end || ' ' || replace(l.tbl, '_', ' ') as said, l.at, null::text as link from admin_log l where l.actor_id = me order by l.at desc limit 100) x;
  end if;
  return coalesce(r, '[]'::jsonb);
end $$;
revoke all on function public.my_history(text) from public, anon; grant execute on function public.my_history(text) to authenticated;
