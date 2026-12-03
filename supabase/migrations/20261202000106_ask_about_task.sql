-- "ask" on a task opens a chat that knows which task it's about, so both sides see the task at the top of the
-- conversation instead of a message out of nowhere.
alter table public.threads add column about_task uuid references public.tasks (id) on delete set null;

create or replace function public.start_dm(other uuid, about_task uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  t uuid;
  ask boolean;
begin
  if public.is_blocked_between(me, other) then raise exception 'not available'; end if;
  if (select school_id from public.profiles where id = other) is distinct from public.my_school() then
    raise exception 'not at your school';
  end if;
  -- asking the poster about their open task isn't a cold message
  ask := about_task is not null and exists (select 1 from public.tasks k where k.id = about_task and k.poster_id = other and k.status = 'open');
  select th.id into t from public.threads th
   where th.kind = 'dm'
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = me)
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = other)
   limit 1;
  if t is not null then
    if ask then update public.threads set about_task = start_dm.about_task where id = t; end if;
    return t;
  end if;
  insert into public.threads (school_id, kind, created_by, about_task) values (public.my_school(), 'dm', me, case when ask then start_dm.about_task end) returning id into t;
  insert into public.thread_members (thread_id, user_id, request) values (t, me, false), (t, other, not (ask or public.knows(me, other)));
  return t;
end $$;
