-- Notifications people expect that were missing (new messages, friend requests, event updates,
-- comments), per-kind switches, muting a chat, and a way to see and undo your blocks.

alter table public.profiles add column muted_kinds text[] not null default '{}';

-- one place that decides whether to notify: respects the person's switches
create or replace function public.notify(uid uuid, k text, t text, l text default null, b text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if uid is null or uid = auth.uid() then return; end if;
  if exists (select 1 from public.profiles p where p.id = uid and (k = any (p.muted_kinds) or p.suspended_at is not null or p.deleted_at is not null)) then return; end if;
  insert into public.notifications (user_id, kind, title, body, link) values (uid, k, left(t, 140), left(b, 200), l);
end $$;
revoke execute on function public.notify(uuid, text, text, text, text) from authenticated, anon, public;

-- ---------- messages ----------
-- One unread notification per chat at a time (no pile-up), none for muted chats, system lines or
-- class-year spaces (too many people).
create or replace function public.notify_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare th public.threads; who text; label text; m record;
begin
  if new.sender_id is null or new.kind = 'system' then return new; end if;
  select * into th from public.threads where id = new.thread_id;
  if th.class_year is not null or th.kind = 'task' then return new; end if;
  select full_name into who from public.profiles where id = new.sender_id;
  label := case when th.kind = 'dm' then who else who || ' in ' || coalesce(th.name, 'a group') end;
  for m in select tm.user_id from public.thread_members tm
            where tm.thread_id = new.thread_id and tm.user_id <> new.sender_id and not tm.muted
              and not public.is_blocked_between(tm.user_id, new.sender_id)
              and not exists (select 1 from public.notifications n where n.user_id = tm.user_id and n.kind = 'message'
                               and n.link = '/chat/' || new.thread_id and n.read_at is null) loop
    perform public.notify(m.user_id, 'message', label, '/chat/' || new.thread_id,
      case new.kind when 'photo' then 'sent a photo' when 'share' then coalesce(new.body, 'shared something') else new.body end);
  end loop;
  return new;
end $$;
create trigger messages_notify after insert on public.messages for each row execute function public.notify_message();

-- opening a chat clears its notification
create or replace function public.mark_read(t uuid) returns void
language sql security definer set search_path = public as $$
  update public.thread_members set last_read_at = now() where thread_id = t and user_id = auth.uid();
  update public.notifications set read_at = now() where user_id = auth.uid() and kind = 'message' and link = '/chat/' || t and read_at is null;
$$;

-- ---------- friends ----------
create or replace function public.notify_friend() returns trigger
language plpgsql security definer set search_path = public as $$
declare a text; b text;
begin
  select full_name into a from public.profiles where id = new.requester_id;
  select full_name into b from public.profiles where id = new.addressee_id;
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.notify(new.addressee_id, 'friend', a || ' wants to be friends', '/u/' || new.requester_id);
  elsif new.status = 'accepted' and (tg_op = 'INSERT' or old.status <> 'accepted') then
    perform public.notify(new.requester_id, 'friend', 'you and ' || b || ' are friends now', '/u/' || new.addressee_id);
  end if;
  return new;
end $$;
create trigger friendships_notify after insert or update of status on public.friendships for each row execute function public.notify_friend();

-- ---------- event updates reach everyone who saved it ----------
create or replace function public.notify_event_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare title text; r record;
begin
  select e.title into title from public.events e where e.id = new.event_id;
  for r in select user_id from public.event_rsvps where event_id = new.event_id and status in ('saved', 'going') loop
    perform public.notify(r.user_id, 'event_update', 'update · ' || title, '/event/' || new.event_id, new.body);
  end loop;
  return new;
end $$;
create trigger event_updates_notify after insert on public.event_updates for each row execute function public.notify_event_update();

-- ---------- comments on your event or post ----------
create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; what text; who text; parent_author uuid;
begin
  select full_name into who from public.profiles where id = new.author_id;
  if new.target_type = 'event' then select coalesce(host_user_id, created_by), title into owner, what from public.events where id = new.target_id;
  elsif new.target_type = 'post' then select author_id, coalesce(title, 'your post') into owner, what from public.posts where id = new.target_id;
  else return new; end if;
  perform public.notify(owner, 'comment', who || ' commented on ' || what, '/' || new.target_type || '/' || new.target_id, new.body);
  if new.parent_id is not null then
    select author_id into parent_author from public.comments where id = new.parent_id;
    if parent_author is distinct from owner then
      perform public.notify(parent_author, 'comment', who || ' replied to you', '/' || new.target_type || '/' || new.target_id, new.body);
    end if;
  end if;
  return new;
end $$;
create trigger comments_notify after insert on public.comments for each row execute function public.notify_comment();

-- ---------- blocks: see who you've blocked, and undo it ----------
create or replace function public.my_blocks() returns table (user_id uuid, full_name text, avatar_path text, blocked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.avatar_path, b.created_at from public.blocks b join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = auth.uid() order by b.created_at desc
$$;
create or replace function public.unblock_user(other uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = other
$$;
grant execute on function public.my_blocks(), public.unblock_user(uuid) to authenticated;
