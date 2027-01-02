-- The club log (Jan 2): who did what, for the officers. People joining and leaving, roles, money, tasks, events, posts, the page and its
-- link. It writes itself from triggers, so nothing anyone does in the app or the dashboard can skip it. Nothing about elections is in it.
create table if not exists public.org_log (
  id bigint generated always as identity primary key, org_id uuid not null references public.orgs(id) on delete cascade,
  who uuid references public.profiles(id) on delete set null, area text not null check (area in ('people','money','tasks','events','posts','page','notes')),
  did text not null check (char_length(did) <= 60), what text check (char_length(what) <= 160), at timestamptz not null default now());
create index if not exists org_log_at on public.org_log (org_id, at desc, id desc);
alter table public.org_log enable row level security;
revoke all on public.org_log from anon, authenticated;

-- one line. the same thing by the same person within half an hour moves up instead of repeating
create or replace function public.org_log_add(o uuid, w uuid, a text, d text, t text default null) returns void language plpgsql security definer set search_path = public as $$
declare k bigint;
begin
  if o is null or not exists (select 1 from orgs where id = o and not coalesce(student_group, false)) then return; end if;
  select id into k from org_log where org_id = o and at > now() - interval '30 minutes' and who is not distinct from w and area = a and did = d and what is not distinct from left(t, 160) order by at desc limit 1;
  if k is not null then update org_log set at = now() where id = k; return; end if;
  insert into org_log (org_id, who, area, did, what) values (o, (select id from profiles where id = w), a, left(d, 60), left(t, 160));
exception when foreign_key_violation then return;   -- the club itself is being deleted
end $$;
revoke all on function public.org_log_add(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function public.org_log_watch() returns trigger language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); nm text; n jsonb; b jsonb; o uuid;
begin
  n := case when tg_op = 'DELETE' then null else to_jsonb(new) end; b := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  o := coalesce(n ->> 'org_id', b ->> 'org_id')::uuid;
  if tg_table_name = 'org_members' then
    select full_name into nm from profiles where id = coalesce(n ->> 'user_id', b ->> 'user_id')::uuid;
    if tg_op = 'DELETE' then
      if b ->> 'status' = 'active' then if me is null or me = old.user_id then perform org_log_add(o, old.user_id, 'people', 'left'); else perform org_log_add(o, me, 'people', 'removed', nm); end if; end if;
    elsif n ->> 'status' = 'active' and (b is null or b ->> 'status' <> 'active') then
      if me is null or me = new.user_id then perform org_log_add(o, new.user_id, 'people', 'joined'); else perform org_log_add(o, me, 'people', 'let in', nm); end if;
    elsif tg_op = 'UPDATE' and n ->> 'role' is distinct from b ->> 'role' then
      perform org_log_add(o, me, 'people', case n ->> 'role' when 'owner' then 'handed the club to' when 'officer' then case when b ->> 'role' = 'owner' then 'stepped down as owner' else 'made an officer:' end else 'took off the officers:' end, case when b ->> 'role' = 'owner' then null else nm end);
    elsif tg_op = 'UPDATE' and n ->> 'title' is distinct from b ->> 'title' then
      perform org_log_add(o, me, 'people', 'changed a title:', nm || coalesce(', ' || nullif(n ->> 'title', ''), ', none'));
    end if;
  elsif tg_table_name = 'orgs' then
    o := new.id;
    if new.page is distinct from old.page or new.about is distinct from old.about then perform org_log_add(o, me, 'page', 'changed the page'); end if;
    if new.logo_path is distinct from old.logo_path then perform org_log_add(o, me, 'page', 'changed the logo'); end if;
    if new.name is distinct from old.name then perform org_log_add(o, me, 'page', 'renamed the club', new.name); end if;
    if new.handle is distinct from old.handle then perform org_log_add(o, me, 'page', 'changed the link to', new.handle); end if;
    if new.join_policy is distinct from old.join_policy then perform org_log_add(o, me, 'page', 'changed who can join', case new.join_policy::text when 'open' then 'anyone' when 'request' then 'you approve' else 'invite only' end); end if;
  elsif tg_table_name = 'org_ledger' then
    nm := '$' || trim(to_char(coalesce((n ->> 'amount_cents')::int, (b ->> 'amount_cents')::int) / 100.0, 'FM999990.00')) || coalesce(', ' || nullif(coalesce(n ->> 'note', b ->> 'note'), ''), '');
    if tg_op = 'UPDATE' and n ->> 'amount_cents' is not distinct from b ->> 'amount_cents' and n ->> 'note' is not distinct from b ->> 'note' and n ->> 'status' is not distinct from b ->> 'status' then return null; end if;
    perform org_log_add(o, coalesce(me, (n ->> 'created_by')::uuid), 'money', case when tg_op = 'DELETE' then 'removed a line:' when tg_op = 'UPDATE' then case when n ->> 'status' is distinct from b ->> 'status' then 'decided on' else 'changed a line:' end when n ->> 'kind' = 'income' then 'added money in:' else 'added money out:' end, nm);
  elsif tg_table_name = 'org_dues' then
    if tg_op = 'UPDATE' and (n -> 'title', n -> 'amount_cents', n -> 'due_at') is not distinct from (b -> 'title', b -> 'amount_cents', b -> 'due_at') then return null; end if;   -- a reminder went out
    perform org_log_add(o, me, 'money', case tg_op when 'INSERT' then 'set dues:' when 'DELETE' then 'removed dues:' else 'changed dues:' end, coalesce(n ->> 'title', b ->> 'title'));
  elsif tg_table_name = 'org_tasks' then
    if tg_op = 'INSERT' then perform org_log_add(o, coalesce(me, (n ->> 'created_by')::uuid), 'tasks', 'added a task:', n ->> 'title');
    elsif tg_op = 'DELETE' then perform org_log_add(o, me, 'tasks', 'removed a task:', b ->> 'title');
    elsif n ->> 'done_at' is not null and b ->> 'done_at' is null then perform org_log_add(o, coalesce((n ->> 'done_by')::uuid, me), 'tasks', 'finished', n ->> 'title'); end if;
  elsif tg_table_name = 'events' then
    if o is null then return null; end if;
    if tg_op = 'INSERT' then perform org_log_add(o, coalesce(me, (n ->> 'created_by')::uuid), 'events', 'posted an event:', n ->> 'title');
    elsif tg_op = 'DELETE' then perform org_log_add(o, me, 'events', 'deleted an event:', b ->> 'title');
    elsif n ->> 'status' = 'cancelled' and b ->> 'status' <> 'cancelled' then perform org_log_add(o, me, 'events', 'cancelled', n ->> 'title');
    elsif n ->> 'starts_at' is distinct from b ->> 'starts_at' then perform org_log_add(o, me, 'events', 'moved', n ->> 'title');
    elsif n ->> 'title' is distinct from b ->> 'title' or n ->> 'location_name' is distinct from b ->> 'location_name' then perform org_log_add(o, me, 'events', 'changed', n ->> 'title'); end if;
  elsif tg_table_name = 'posts' then
    if o is null or n ->> 'kind' = 'event' then return null; end if;
    perform org_log_add(o, coalesce(me, (n ->> 'author_id')::uuid), 'posts', 'posted', coalesce(nullif(n ->> 'title', ''), left(n ->> 'body', 80)));
  elsif tg_table_name = 'org_notes' then perform org_log_add(o, coalesce(me, (n ->> 'author_id')::uuid), 'notes', case tg_op when 'INSERT' then 'wrote' when 'DELETE' then 'deleted a note:' else 'changed a note:' end, coalesce(n ->> 'title', b ->> 'title'));
  end if;
  return null;
exception when others then return null;   -- the log never stops the thing itself from working
end $$;
revoke all on function public.org_log_watch() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['org_members','org_ledger','org_dues','org_tasks','events','org_notes'] loop
    execute format('drop trigger if exists zz_org_log on public.%I', t);
    execute format('create trigger zz_org_log after insert or update or delete on public.%I for each row execute function public.org_log_watch()', t);
  end loop;
  drop trigger if exists zz_org_log on public.posts; create trigger zz_org_log after insert on public.posts for each row execute function public.org_log_watch();
  drop trigger if exists zz_org_log on public.orgs; create trigger zz_org_log after update of page, about, logo_path, name, handle, join_policy on public.orgs for each row execute function public.org_log_watch();
end $$;

/* what officers see: newest first, a page at a time */
create or replace function public.ws_log(o uuid, kind text default null, before bigint default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform ws_need(o);
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'area', l.area, 'did', l.did, 'what', l.what, 'at', l.at, 'who', l.who, 'name', p.full_name, 'avatar', p.avatar_path) order by l.at desc, l.id desc)
    from (select * from org_log x where x.org_id = o and (ws_log.kind is null or x.area = ws_log.kind)
      and (before is null or (x.at, x.id) < (select y.at, y.id from org_log y where y.id = before and y.org_id = o)) order by x.at desc, x.id desc limit 50) l left join profiles p on p.id = l.who), '[]'::jsonb);
end $$;
revoke all on function public.ws_log(uuid, text, bigint) from public, anon; grant execute on function public.ws_log(uuid, text, bigint) to authenticated;

-- what already happened, from what each thing remembers about itself, so the log isn't empty the first time it's opened
insert into public.org_log (org_id, who, area, did, what, at)
  select * from (
    select m.org_id, m.user_id, 'people', 'joined', null::text, m.joined_at from public.org_members m join public.orgs g on g.id = m.org_id where m.status = 'active' and not coalesce(g.student_group, false)
    union all select t.org_id, coalesce(t.done_by, t.created_by), 'tasks', 'finished', left(t.title, 160), t.done_at from public.org_tasks t where t.done_at is not null
    union all select l.org_id, l.created_by, 'money', case when l.kind = 'income' then 'added money in:' else 'added money out:' end, left('$' || trim(to_char(l.amount_cents / 100.0, 'FM999990.00')) || coalesce(', ' || nullif(l.note, ''), ''), 160), l.created_at from public.org_ledger l
    union all select e.org_id, e.created_by, 'events', 'posted an event:', left(e.title, 160), e.created_at from public.events e join public.orgs g on g.id = e.org_id where e.created_by is not null and not coalesce(g.student_group, false)
  ) x(org_id, who, area, did, what, at) where x.at between now() - interval '200 days' and now() and not exists (select 1 from public.org_log) order by x.at;
