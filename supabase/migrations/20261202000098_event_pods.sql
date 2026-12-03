-- "Meet up before": going to something alone is the hard part. Join a small group (up to 6) of others going and you
-- get a little chat to meet up beforehand. The first to join starts one; the next people fill it, then a new one opens.

alter table public.threads add column if not exists event_id uuid references public.events (id) on delete cascade;
create index if not exists threads_event on public.threads (event_id) where event_id is not null;

create or replace function public.join_event_pod(e uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare ev public.events; t uuid; me uuid := auth.uid(); nm text;
begin
  select * into ev from public.events where id = e and school_id = public.my_school();
  if not found then raise exception 'not found'; end if;
  if ev.starts_at < now() - interval '2 hours' then raise exception 'this already happened'; end if;
  select th.id into t from public.threads th join public.thread_members m on m.thread_id = th.id where th.event_id = e and m.user_id = me limit 1;
  if t is not null then return t; end if;
  -- the oldest group that still has room, so groups fill up before new ones start
  select th.id into t from public.threads th
   where th.event_id = e and (select count(*) from public.thread_members m where m.thread_id = th.id) < 6
   order by th.created_at limit 1;
  if t is null then
    insert into public.threads (school_id, kind, name, event_id, created_by)
    values (ev.school_id, 'group', left('meet up · ' || ev.title, 60), e, me) returning id into t;
  end if;
  insert into public.thread_members (thread_id, user_id) values (t, me) on conflict do nothing;
  select split_part(full_name, ' ', 1) into nm from public.profiles where id = me;
  perform public.system_message(t, nm || ' joined · say hi and pick a spot to meet before');
  -- joining a group means you're going
  insert into public.event_rsvps (event_id, user_id, status) values (e, me, 'going')
    on conflict (event_id, user_id) do update set status = 'going';
  return t;
end $$;

create or replace function public.leave_event_pod(e uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid; nm text;
begin
  select th.id into t from public.threads th join public.thread_members m on m.thread_id = th.id where th.event_id = e and m.user_id = auth.uid() limit 1;
  if t is null then return; end if;
  delete from public.thread_members where thread_id = t and user_id = auth.uid();
  select split_part(full_name, ' ', 1) into nm from public.profiles where id = auth.uid();
  perform public.system_message(t, nm || ' left the group');
end $$;

-- your group for an event (who's in it), or how many groups are going if you're not in one
create or replace function public.event_pod(e uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with mine as (select th.id from public.threads th join public.thread_members m on m.thread_id = th.id where th.event_id = e and m.user_id = auth.uid() limit 1)
  select jsonb_build_object(
    'thread_id', (select id from mine),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) order by m.joined_at)
        from public.thread_members m join public.profiles p on p.id = m.user_id where m.thread_id = (select id from mine)), '[]'::jsonb),
    'groups', (select count(*) from public.threads th where th.event_id = e and exists (select 1 from public.thread_members m where m.thread_id = th.id)),
    'people', (select count(*) from public.thread_members m join public.threads th on th.id = m.thread_id where th.event_id = e))
  where exists (select 1 from public.events where id = e and school_id = public.my_school())
$$;

grant execute on function public.join_event_pod(uuid), public.leave_event_pod(uuid), public.event_pod(uuid) to authenticated;
