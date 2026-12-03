-- Message requests. A first message from someone you don't know lands in "requests", not your chats, and they
-- can only send a few until you answer. You know someone if you're friends, you're in a small org together
-- (60 members or fewer: a 400-person org doesn't make strangers acquaintances), you run an org they're in or the
-- other way round, you share a task, one of you lists a service, or they're asking about a task you posted.
alter table public.thread_members add column request boolean not null default false;

create or replace function public.knows(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.are_friends(a, b)
    or exists (select 1 from org_members x join org_members y on y.org_id = x.org_id
                where x.user_id = a and y.user_id = b and x.status = 'active' and y.status = 'active'
                  and ((x.role <> 'member' or y.role <> 'member')
                    or (select count(*) from org_members m where m.org_id = x.org_id and m.status = 'active') <= 60))
    or exists (select 1 from tasks t where t.status in ('claimed', 'proof', 'review', 'completed')
                and ((t.poster_id = a and t.claimer_id = b) or (t.poster_id = b and t.claimer_id = a)))
    -- someone who lists a service is open for business: messages about it go straight through
    or exists (select 1 from services s where s.provider_id in (a, b) and s.active)
$$;

drop function if exists public.start_dm(uuid);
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
  select th.id into t from public.threads th
   where th.kind = 'dm'
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = me)
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = other)
   limit 1;
  if t is not null then return t; end if;
  -- asking the poster about their open task isn't a cold message
  ask := about_task is not null and exists (select 1 from public.tasks k where k.id = about_task and k.poster_id = other and k.status = 'open');
  insert into public.threads (school_id, kind, created_by) values (public.my_school(), 'dm', me) returning id into t;
  insert into public.thread_members (thread_id, user_id, request) values (t, me, false), (t, other, not (ask or public.knows(me, other)));
  return t;
end $$;

-- answering a request accepts it; until then the sender gets three messages
create or replace function public.message_requests_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sender_id is null then return new; end if;
  update thread_members set request = false where thread_id = new.thread_id and user_id = new.sender_id and request;
  if exists (select 1 from thread_members m where m.thread_id = new.thread_id and m.user_id <> new.sender_id and m.request)
     and (select count(*) from messages where thread_id = new.thread_id and sender_id = new.sender_id) >= 3 then
    raise exception 'they haven''t accepted your message request yet';
  end if;
  return new;
end $$;
create trigger messages_request_guard before insert on public.messages for each row execute function public.message_requests_guard();

create or replace function public.accept_request(t uuid) returns void
language sql security definer set search_path = public as $$
  update thread_members set request = false where thread_id = t and user_id = auth.uid()
$$;
-- deleting a request: you leave the conversation. they aren't told.
create or replace function public.decline_request(t uuid) returns void
language sql security definer set search_path = public as $$
  delete from thread_members where thread_id = t and user_id = auth.uid() and request
$$;

revoke all on function public.knows(uuid, uuid), public.start_dm(uuid, uuid), public.accept_request(uuid), public.decline_request(uuid) from public, anon;
grant execute on function public.start_dm(uuid, uuid), public.accept_request(uuid), public.decline_request(uuid) to authenticated;
