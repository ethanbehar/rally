-- 1. A task's room (its "exact spot" line) is kept in its own table that only the poster and whoever took the task
--    can read. Before, it sat on the task itself, where anyone who could see the task could read it.
-- 2. A goal can belong to an org (a food drive is the service club's to run and update, not the school's).
-- 3. A few event recaps on the sample campus, with real dates behind them.

-- ---------- 1. the private line ----------
create table if not exists public.task_private (task_id uuid primary key references public.tasks(id) on delete cascade, directions text check (char_length(directions) <= 80));
alter table public.task_private enable row level security;
create or replace function public.task_spot_stash() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.directions is null or btrim(new.directions) = '' then return null; end if;
  insert into task_private (task_id, directions) values (new.id, new.directions) on conflict (task_id) do update set directions = excluded.directions;
  perform set_config('rally.bypass', 'on', true);
  update tasks set directions = null where id = new.id;   -- nothing readable is left on the task
  return null;
end $$;
drop trigger if exists task_spot_stash on public.tasks;
create trigger task_spot_stash after insert or update of directions on public.tasks for each row execute function public.task_spot_stash();
/** The room or exact spot, for the two people doing the task. Anyone else gets nothing. */
create or replace function public.task_spot(t uuid) returns text
language sql stable security definer set search_path = public as $$
  select p.directions from task_private p join tasks k on k.id = p.task_id where p.task_id = t and auth.uid() in (k.poster_id, k.claimer_id)
$$;
revoke execute on function public.task_spot(uuid) from anon, public;
grant execute on function public.task_spot(uuid) to authenticated;
do $$ begin
  perform set_config('rally.bypass', 'on', true);
  insert into public.task_private (task_id, directions) select id, directions from public.tasks where directions is not null and btrim(directions) <> '' on conflict (task_id) do nothing;
  update public.tasks set directions = null where directions is not null;
end $$;

-- ---------- 2. goals an org owns ----------
alter table public.campus_goals add column if not exists org_id uuid references public.orgs(id) on delete cascade;
create or replace function public.goals_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'blurb', g.blurb, 'kind', g.kind, 'place', g.place, 'target', g.target, 'count', public.goal_count(g), 'manual_count', g.manual_count,
      'starts_at', g.starts_at, 'ends_at', g.ends_at, 'live', g.live, 'org_id', g.org_id, 'org_name', o.name, 'mine', g.org_id is not null and public.is_org_officer(g.org_id)) order by g.created_at desc), '[]'::jsonb)
    from campus_goals g left join orgs o on o.id = g.org_id
   where g.school_id = public.my_school() and ((g.live and (g.ends_at is null or g.ends_at > now() - interval '3 days')) or public.is_mod() or (g.org_id is not null and public.is_org_officer(g.org_id)))
$$;
/** An org's officers set their org's goal and keep its number current. One running goal per org. */
create or replace function public.org_goal_save(o uuid, title_ text, target_ int, count_ int, blurb_ text default null, done_ boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid; s uuid;
begin
  if not public.is_org_officer(o) then raise exception 'only this org''s officers can set its goal'; end if;
  select school_id into s from orgs where id = o;
  if length(btrim(coalesce(title_, ''))) < 3 or coalesce(target_, 0) < 1 then raise exception 'it needs a name and a target'; end if;
  select id into id_ from campus_goals where org_id = o and live order by created_at desc limit 1;
  if id_ is null then
    insert into campus_goals (school_id, org_id, title, blurb, kind, target, manual_count, created_by) values (s, o, btrim(title_), nullif(btrim(coalesce(blurb_, '')), ''), 'manual', target_, greatest(0, coalesce(count_, 0)), auth.uid()) returning id into id_;
  else
    update campus_goals set title = btrim(title_), blurb = nullif(btrim(coalesce(blurb_, '')), ''), target = target_, manual_count = greatest(0, coalesce(count_, 0)), live = not coalesce(done_, false) where id = id_;
  end if;
  return id_;
end $$;
revoke execute on function public.org_goal_save(uuid, text, int, int, text, boolean) from anon, public;
grant execute on function public.org_goal_save(uuid, text, int, int, text, boolean) to authenticated;

-- ---------- 3. recaps on the sample campus ----------
do $$
declare demo uuid; ppl uuid[]; ev record; i int := 0;
  pics text[] := array['https://rallyu.app/demo/concert.jpg', 'https://rallyu.app/demo/jump.jpg', 'https://rallyu.app/demo/sunset.jpg', 'https://rallyu.app/demo/costume.jpg', 'https://rallyu.app/demo/leaves.jpg', 'https://rallyu.app/demo/peoples.jpg', 'https://rallyu.app/demo/river.jpg', 'https://rallyu.app/demo/pumpkin.jpg'];
  lines text[] := array['that was a night', 'thanks to everyone who came out', 'same time next month', 'we ran out of pizza in twenty minutes'];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  select array_agg(id order by md5(id::text)) into ppl from public.profiles where school_email like 'demo.%' and deleted_at is null and school_id = demo;
  if ppl is null then return; end if;
  if exists (select 1 from public.posts where school_id = demo and kind = 'recap' and author_id = any (ppl) and created_at > now() - interval '21 days') then return; end if;
  perform set_config('rally.bypass', 'on', true);
  for ev in select e.id, e.title, e.org_id, e.starts_at from public.events e
             where e.school_id = demo and e.starts_at < now() - interval '6 hours' and e.starts_at > now() - interval '30 days' order by e.starts_at desc limit 4
  loop
    i := i + 1;
    begin
      insert into public.posts (school_id, author_id, org_id, kind, title, body, image_paths, event_id, created_at)
      values (demo, ppl[1 + i % cardinality(ppl)], ev.org_id, 'recap', ev.title, lines[1 + i % 4], array[pics[1 + (i * 2) % 8], pics[1 + (i * 2 + 1) % 8], pics[1 + (i * 2 + 3) % 8]], ev.id, ev.starts_at + interval '14 hours');
    exception when others then raise notice 'recap skipped: %', sqlerrm; end;
  end loop;
  raise notice 'sample recaps: %', i;
end $$;
