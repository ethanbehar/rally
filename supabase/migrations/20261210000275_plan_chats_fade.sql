-- A chat made for a plan (friends picked one by one, not an existing group chat) fades out of your messages a day
-- after the plan, so a month of plans doesn't leave a month of dead group chats. If anyone keeps talking after that,
-- or taps "keep this chat", it stays as an ordinary group chat. Nothing is deleted: a faded chat still opens from
-- the plan.
alter table public.threads add column if not exists fades_at timestamptz;

create or replace function public.plan_chat_fade() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.own_chat and new.thread_id is not null then
    update threads set fades_at = new.at + interval '1 day' where id = new.thread_id and (fades_at is not null or tg_op = 'INSERT' or old.thread_id is distinct from new.thread_id or old.own_chat is distinct from new.own_chat);
  end if;
  return new;
end $$;
drop trigger if exists plans_chat_fade on public.plans;
create trigger plans_chat_fade after insert or update of own_chat, thread_id, at on public.plans for each row execute function public.plan_chat_fade();

-- talking after it faded keeps it
create or replace function public.messages_keep_faded() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.sender_id is not null then
    update threads set fades_at = null where id = new.thread_id and fades_at is not null and fades_at < now();
  end if;
  return new;
end $$;
drop trigger if exists messages_keep_faded on public.messages;
create trigger messages_keep_faded after insert on public.messages for each row execute function public.messages_keep_faded();

create or replace function public.chat_keep(t uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from thread_members where thread_id = t and user_id = auth.uid()) then raise exception 'you''re not in that chat'; end if;
  update threads set fades_at = null where id = t;
end $$;
revoke all on function public.chat_keep(uuid) from public, anon;
grant execute on function public.chat_keep(uuid) to authenticated;

-- plan chats made before this: fade a day after their plan
update public.threads t set fades_at = p.at + interval '1 day' from public.plans p where p.thread_id = t.id and p.own_chat and t.fades_at is null;
