-- Project chats: a group chat for getting one thing done (spring fest leads, a hackathon team), which can be
-- linked to one or more orgs so it shows up in each org's space and their members can find and join it.
-- Plus pinned messages in any chat.
alter table public.threads add column if not exists project boolean not null default false;
alter table public.threads add column if not exists org_ids uuid[] not null default '{}';
create index if not exists threads_org_ids on public.threads using gin (org_ids);

alter table public.messages add column if not exists pinned_at timestamptz;
alter table public.messages add column if not exists pinned_by uuid references public.profiles (id) on delete set null;

create or replace function public.create_project(project_name text, people uuid[] default '{}', orgs uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t uuid; o uuid; p uuid;
begin
  if char_length(trim(coalesce(project_name, ''))) < 2 then raise exception 'give the project a name'; end if;
  foreach o in array coalesce(orgs, '{}') loop
    if not exists (select 1 from public.org_members where org_id = o and user_id = me and status = 'active') then raise exception 'you can only link orgs you''re in'; end if;
  end loop;
  insert into public.threads (school_id, kind, name, project, org_ids, created_by)
  values (public.my_school(), 'group', left(trim(project_name), 60), true, coalesce(orgs, '{}'), me) returning id into t;
  insert into public.thread_members (thread_id, user_id) values (t, me);
  foreach p in array coalesce(people, '{}') loop
    -- friends, or people in one of the linked orgs
    if public.are_friends(me, p) or exists (select 1 from public.org_members m where m.user_id = p and m.status = 'active' and m.org_id = any (coalesce(orgs, '{}'))) then
      insert into public.thread_members (thread_id, user_id) values (t, p) on conflict do nothing;
    end if;
  end loop;
  perform public.system_message(t, (select split_part(full_name, ' ', 1) from public.profiles where id = me) || ' started the project');
  return t;
end $$;
grant execute on function public.create_project(text, uuid[], uuid[]) to authenticated;

-- link or unlink an org; anyone in the project who's also in that org can do it
create or replace function public.link_project_org(t uuid, o uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_thread_member(t) or not (select project from public.threads where id = t) then raise exception 'not your project'; end if;
  if on_ and not exists (select 1 from public.org_members where org_id = o and user_id = auth.uid() and status = 'active') then raise exception 'you can only link orgs you''re in'; end if;
  update public.threads set org_ids = case when on_ then (select array_agg(distinct x) from unnest(org_ids || o) x) else array_remove(org_ids, o) end where id = t;
end $$;
grant execute on function public.link_project_org(uuid, uuid, boolean) to authenticated;

-- members of a linked org can join from the org's space
create or replace function public.join_project(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare th public.threads;
begin
  select * into th from public.threads where id = t;
  if th.id is null or not th.project then raise exception 'not a project'; end if;
  if not exists (select 1 from public.org_members m where m.user_id = auth.uid() and m.status = 'active' and m.org_id = any (th.org_ids)) then raise exception 'join one of its orgs first'; end if;
  insert into public.thread_members (thread_id, user_id) values (t, auth.uid()) on conflict do nothing;
  if found then perform public.system_message(t, (select split_part(full_name, ' ', 1) from public.profiles where id = auth.uid()) || ' joined'); end if;
end $$;
grant execute on function public.join_project(uuid) to authenticated;

-- projects linked to an org, for its space
create or replace function public.org_projects(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'last_message_at', t.last_message_at,
      'people', (select count(*) from public.thread_members m where m.thread_id = t.id),
      'mine', public.is_thread_member(t.id),
      'orgs', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'logo_path', x.logo_path, 'color', x.color)) from public.orgs x where x.id = any (t.org_ids)))
    order by t.last_message_at desc), '[]'::jsonb)
  from public.threads t
  where t.project and o = any (t.org_ids)
    and exists (select 1 from public.org_members m where m.org_id = o and m.user_id = auth.uid() and m.status = 'active')
$$;
grant execute on function public.org_projects(uuid) to authenticated;

-- pin or unpin a message: anyone in a dm or group, officers in an org channel
create or replace function public.pin_message(m uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare th public.threads;
begin
  select t.* into th from public.threads t join public.messages x on x.thread_id = t.id where x.id = m;
  if th.id is null or not public.is_thread_member(th.id) then raise exception 'not in this chat'; end if;
  if th.kind = 'org_channel' and not public.is_org_officer(th.org_id) then raise exception 'officers pin messages here'; end if;
  update public.messages set pinned_at = case when on_ then now() end, pinned_by = case when on_ then auth.uid() end where id = m;
  if on_ then perform public.system_message(th.id, (select split_part(full_name, ' ', 1) from public.profiles where id = auth.uid()) || ' pinned a message'); end if;
end $$;
grant execute on function public.pin_message(uuid, boolean) to authenticated;

-- a sample project for Ethan, linked to two clubs he helps run
do $$
declare me uuid; ppl uuid[]; t uuid; o1 uuid; o2 uuid;
begin
  select id into me from public.profiles where lower(school_email) = 'behare2@rpi.edu';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%';
  select id into o1 from public.orgs where slug = 'demo-rocket';
  select id into o2 from public.orgs where slug = 'demo-esoc';
  if me is null or o1 is null or o2 is null or coalesce(cardinality(ppl), 0) < 10 or exists (select 1 from public.threads where project and name = 'demo day launch') then return; end if;
  insert into public.threads (school_id, kind, name, project, org_ids, created_by, last_message_at)
  values ((select school_id from public.profiles where id = me), 'group', 'demo day launch', true, array[o1, o2], ppl[12], now() - interval '35 minutes') returning id into t;
  insert into public.thread_members (thread_id, user_id) select t, x from unnest(array[me, ppl[12], ppl[5], ppl[8]]) x on conflict do nothing;
  insert into public.messages (thread_id, sender_id, body, created_at) values
    (t, ppl[12], 'rocket society is in for a live launch at demo day', now() - interval '3 hours'),
    (t, ppl[5], 'love it. we need the field permit from the union by friday', now() - interval '2 hours'),
    (t, ppl[8], 'I can draft it tonight', now() - interval '90 minutes'),
    (t, ppl[12], 'here''s the run of show https://rallyu.app/about', now() - interval '35 minutes');
  update public.messages set pinned_at = now() - interval '30 minutes', pinned_by = ppl[12] where thread_id = t and body like 'here''s the run%';
end $$;
