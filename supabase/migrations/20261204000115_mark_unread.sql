-- Hold a chat or channel and mark it unread: it goes back to looking new until you open it again.
create or replace function public.mark_unread(t uuid) returns void
language sql security definer set search_path = public as $$
  update public.thread_members set last_read_at = (select th.last_message_at - interval '1 second' from public.threads th where th.id = t)
   where thread_id = t and user_id = auth.uid();
$$;
revoke all on function public.mark_unread(uuid) from public, anon;
grant execute on function public.mark_unread(uuid) to authenticated;

-- Group chats: anyone in it adds friends; anyone can share an invite link (for people who aren't friends);
-- whoever started the group can take people out.
alter table public.threads add column if not exists invite_code text unique;

create or replace function public.group_invite_code(t uuid) returns text
language plpgsql security definer set search_path = public as $$
declare th public.threads; code text;
begin
  select * into th from public.threads where id = t;
  if th.id is null or th.kind <> 'group' or th.home_id is not null or th.class_year is not null or not public.is_thread_member(t) then raise exception 'only group chats have invite links'; end if;
  if th.invite_code is not null then return th.invite_code; end if;
  code := lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  update public.threads set invite_code = code where id = t;
  return code;
end $$;

create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare th public.threads; who text;
begin
  select * into th from public.threads where invite_code = lower(trim(code)) and kind = 'group';
  if th.id is null then raise exception 'that invite link doesn''t work anymore'; end if;
  if th.school_id is distinct from public.my_school() then raise exception 'that group is at another school'; end if;
  if public.is_thread_member(th.id) then return th.id; end if;
  if (select count(*) from public.thread_members where thread_id = th.id) >= 50 then raise exception 'groups hold 50 people'; end if;
  if exists (select 1 from public.thread_members m where m.thread_id = th.id and public.is_blocked_between(m.user_id, auth.uid())) then raise exception 'you can''t join this one'; end if;
  insert into public.thread_members (thread_id, user_id) values (th.id, auth.uid()) on conflict do nothing;
  select full_name into who from public.profiles where id = auth.uid();
  perform public.system_message(th.id, coalesce(who, 'someone') || ' joined with the link');
  return th.id;
end $$;

-- a new link: the old one stops working (for when it got passed around too far)
create or replace function public.reset_group_link(t uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.threads where id = t and kind = 'group' and created_by = auth.uid()) then raise exception 'only whoever started the group can do that'; end if;
  update public.threads set invite_code = null where id = t;
  return public.group_invite_code(t);
end $$;

create or replace function public.remove_from_group(t uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare th public.threads;
begin
  select * into th from public.threads where id = t;
  if th.id is null or th.kind <> 'group' or th.created_by is distinct from auth.uid() then raise exception 'only whoever started the group can take people out'; end if;
  if uid = auth.uid() then raise exception 'leave the group instead'; end if;
  delete from public.thread_members where thread_id = t and user_id = uid;
  if found then
    perform public.system_message(t, (select full_name from public.profiles where id = auth.uid()) || ' removed ' || (select full_name from public.profiles where id = uid));
  end if;
end $$;

revoke all on function public.group_invite_code(uuid), public.join_group(text), public.reset_group_link(uuid), public.remove_from_group(uuid, uuid) from public, anon;
grant execute on function public.group_invite_code(uuid), public.join_group(text), public.reset_group_link(uuid), public.remove_from_group(uuid, uuid) to authenticated;
