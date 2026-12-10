-- Location follows group chats. On "close friends" mode you can turn sharing on per group chat: friends in that
-- chat can see you, and leaving the chat ends it (the membership row goes). It's off for everyone by default, so
-- being added to a chat, or someone joining by its link, never shows anyone where you are. Only friends ever see
-- you, wherever you share. Ghost ("off") still hides you everywhere.
alter table public.thread_members add column if not exists share_location boolean not null default false;

create or replace function public.can_see_location(owner uuid, viewer uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = viewer or (
    public.are_friends(owner, viewer)
    and not public.is_suspended(owner)
    and case (select location_mode from public.profiles where id = owner)
          when 'friends' then true
          when 'groups' then exists (
              select 1 from public.share_groups g join public.share_group_members m on m.group_id = g.id
               where g.owner_id = owner and g.active and m.user_id = viewer)
            or exists (
              select 1 from public.thread_members a join public.thread_members b on b.thread_id = a.thread_id join public.threads t on t.id = a.thread_id
               where a.user_id = owner and a.share_location and b.user_id = viewer and t.kind = 'group' and not coalesce(b.request, false))
          else false
        end)
$$;

create or replace function public.set_chat_location(t uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from threads where id = t and kind = 'group') then raise exception 'only group chats share location'; end if;
  update thread_members set share_location = coalesce(on_, false) where thread_id = t and user_id = auth.uid();
  if not found then raise exception 'you''re not in that chat'; end if;
end $$;
revoke all on function public.set_chat_location(uuid, boolean) from public, anon;
grant execute on function public.set_chat_location(uuid, boolean) to authenticated;
