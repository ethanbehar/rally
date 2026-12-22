-- Sending a message marks the chat read for the sender. A message sent from outside the chat screen (an "on my way"
-- from the map, a wave from a profile) left the sender's own chat showing as unread with a badge.
create or replace function public.messages_sender_read() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sender_id is not null then
    update public.thread_members set last_read_at = greatest(last_read_at, new.created_at)
      where thread_id = new.thread_id and user_id = new.sender_id;
  end if;
  return new;
end $$;
drop trigger if exists messages_sender_read on public.messages;
create trigger messages_sender_read after insert on public.messages for each row execute function public.messages_sender_read();
