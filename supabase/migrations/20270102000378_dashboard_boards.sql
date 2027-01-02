-- The club dashboard you can work in: tasks move between to do, doing and done and keep the order you put them in, anything can be starred for
-- every officer to see, and a question can be marked as dealt with somewhere else.
alter table public.org_tasks add column if not exists stage text not null default 'todo';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'org_tasks_stage') then
    alter table public.org_tasks add constraint org_tasks_stage check (stage in ('todo', 'doing'));
    -- they start in the order they were shown in: soonest first
    update public.org_tasks t set position = x.n from (select id, row_number() over (partition by org_id order by due_on nulls last, position, created_at)::int as n from public.org_tasks) x where x.id = t.id;
  end if;
end $$;
alter table public.org_inbox add column if not exists handled_at timestamptz;

create or replace function public.ws_task_json(t org_tasks) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', t.id, 'org_id', t.org_id, 'title', t.title, 'due_on', t.due_on, 'done', t.done_at is not null, 'done_at', t.done_at, 'stage', case when t.done_at is not null then 'done' else t.stage end,
    'owner_id', t.owner_id, 'owner', (select split_part(full_name, ' ', 1) from profiles where id = t.owner_id),
    'owner_path', (select avatar_path from profiles where id = t.owner_id),
    'event_id', t.event_id, 'event', (select title from events where id = t.event_id), 'note_id', t.note_id, 'mine', t.owner_id = auth.uid()) $$;

create or replace function public.ws_tasks(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(public.ws_task_json(t) order by (t.done_at is not null), case when t.done_at is null then t.position end, t.done_at desc, t.created_at), '[]'::jsonb)
    from org_tasks t where t.org_id = o and (t.done_at is null or t.done_at > now() - interval '30 days'));
end $$;

/** put a task in a column, and that column in this order */
create or replace function public.ws_task_move(o uuid, task uuid, to_stage text, ids uuid[] default null) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  if to_stage not in ('todo', 'doing', 'done') then raise exception 'no such column'; end if;
  if cardinality(coalesce(ids, '{}')) > 500 then raise exception 'too many tasks'; end if;
  update org_tasks set stage = case when to_stage = 'done' then stage else to_stage end,
      done_at = case when to_stage = 'done' then coalesce(done_at, now()) end, done_by = case when to_stage = 'done' then coalesce(done_by, auth.uid()) end
    where id = task and org_id = o;
  if not found then raise exception 'no such task'; end if;
  if ids is not null and to_stage <> 'done' then
    update org_tasks t set position = i.n from unnest(ids) with ordinality i(id, n) where t.id = i.id and t.org_id = o and t.position is distinct from i.n;
  end if;
end $$;

create table if not exists public.org_stars (
  org_id uuid not null references public.orgs(id) on delete cascade, kind text not null check (kind in ('task', 'question', 'event', 'member', 'money', 'note', 'content')), ref uuid not null,
  by uuid references public.profiles(id) on delete set null, at timestamptz not null default now(), primary key (org_id, kind, ref));
alter table public.org_stars enable row level security;
revoke all on public.org_stars from anon, authenticated;

create or replace function public.ws_star(o uuid, k text, x uuid, is_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  if not is_on then delete from org_stars where org_id = o and kind = k and ref = x; return; end if;
  if not (case k when 'task' then exists (select 1 from org_tasks where id = x and org_id = o) when 'question' then exists (select 1 from org_inbox where id = x and org_id = o)
      when 'event' then exists (select 1 from events where id = x and org_id = o) when 'member' then exists (select 1 from org_members where user_id = x and org_id = o)
      when 'money' then exists (select 1 from org_ledger where id = x and org_id = o) when 'note' then exists (select 1 from org_notes where id = x and org_id = o)
      when 'content' then exists (select 1 from org_content where id = x and org_id = o) else false end) then raise exception 'that''s not this club''s'; end if;
  if (select count(*) from org_stars where org_id = o) >= 200 then raise exception 'that''s a lot of stars. take a few off first'; end if;
  insert into org_stars (org_id, kind, ref, by) values (o, k, x, auth.uid()) on conflict do nothing;
end $$;

/** what's starred, newest first, with enough to show it. something that's been deleted since is left out */
create or replace function public.ws_stars(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', s.kind, 'id', s.ref, 'title', s.title, 'sub', s.sub) order by s.at desc), '[]'::jsonb) from (
    select s.kind, s.ref, s.at, x.title, x.sub from org_stars s cross join lateral (
      select t.title, coalesce((select split_part(full_name, ' ', 1) from profiles where id = t.owner_id), '') as sub from org_tasks t where s.kind = 'task' and t.id = s.ref and t.org_id = o and t.done_at is null
      union all select i.body, (select split_part(full_name, ' ', 1) from profiles where id = i.from_user) from org_inbox i where s.kind = 'question' and i.id = s.ref and i.org_id = o
      union all select e.title, to_char(e.starts_at at time zone 'America/New_York', 'FMmon FMdd') from events e where s.kind = 'event' and e.id = s.ref and e.org_id = o
      union all select p.full_name, coalesce(m.title, m.role::text) from org_members m join profiles p on p.id = m.user_id where s.kind = 'member' and m.user_id = s.ref and m.org_id = o
      union all select coalesce(l.note, l.category), '$' || trim(to_char(l.amount_cents / 100.0, 'FM999990.00')) from org_ledger l where s.kind = 'money' and l.id = s.ref and l.org_id = o
      union all select n.title, to_char(n.held_on, 'FMmon FMdd') from org_notes n where s.kind = 'note' and n.id = s.ref and n.org_id = o
      union all select c.title, to_char(c.due_on, 'FMmon FMdd') from org_content c where s.kind = 'content' and c.id = s.ref and c.org_id = o) x
     where s.org_id = o) s);
end $$;

/** a question answered in person, or that needs no answer: it stops waiting */
create or replace function public.ws_question_handled(q uuid, is_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare o uuid := (select org_id from org_inbox where id = q);
begin
  if o is null then raise exception 'that question is gone'; end if;
  perform public.ws_need(o);
  update org_inbox set handled_at = case when is_on then now() end where id = q;
end $$;
revoke all on function public.ws_task_move(uuid, uuid, text, uuid[]), public.ws_star(uuid, text, uuid, boolean), public.ws_stars(uuid), public.ws_question_handled(uuid, boolean) from public, anon;
grant execute on function public.ws_task_move(uuid, uuid, text, uuid[]), public.ws_star(uuid, text, uuid, boolean), public.ws_stars(uuid), public.ws_question_handled(uuid, boolean) to authenticated;

/* the photos channel is the club's choice. board and then photos always come first; the club's own channels follow in its order */
alter table public.orgs add column if not exists photos_off boolean not null default false;
create or replace function public.ws_photos(o uuid, is_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin perform public.ws_need(o); update orgs set photos_off = not is_on where id = o; end $$;
revoke all on function public.ws_photos(uuid, boolean) from public, anon;
grant execute on function public.ws_photos(uuid, boolean) to authenticated;
