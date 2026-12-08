-- Editing a message, like a phone's messages: your own text messages, for 15 minutes after sending, up to five times.
-- It says "edited", and anyone in the chat can tap that to see what it said before, so a message can't quietly change
-- meaning after people have answered it. Edits go through the same word filter and automatic review as new messages.

alter table public.messages add column if not exists edited_at timestamptz;

create table if not exists public.message_edits (
  id bigint generated always as identity primary key,
  message_id uuid not null references public.messages(id) on delete cascade,
  body text, edited_at timestamptz not null default now());
create index if not exists message_edits_message on public.message_edits (message_id, edited_at);
alter table public.message_edits enable row level security;
grant select on public.message_edits to authenticated;
drop policy if exists message_edits_read on public.message_edits;
create policy message_edits_read on public.message_edits for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and m.deleted_at is null and public.is_thread_member(m.thread_id)));

create or replace function public.edit_message(m uuid, body_ text) returns void
language plpgsql security definer set search_path = public as $$
declare msg public.messages; b text := btrim(coalesce(body_, ''));
begin
  select * into msg from messages where id = m and sender_id = auth.uid() and deleted_at is null;
  if msg.id is null or msg.kind <> 'text' then raise exception 'you can only edit your own messages'; end if;
  if msg.body ~ '^\[\[[^\]]{1,24}\]\]$' then raise exception 'stickers can''t be edited'; end if;
  if msg.created_at < now() - interval '15 minutes' then raise exception 'messages can be edited for 15 minutes after sending'; end if;
  if b = '' then raise exception 'unsend it instead'; end if;
  if length(b) > 4000 then raise exception 'that''s too long'; end if;
  if b = msg.body then return; end if;
  if (select count(*) from message_edits where message_id = m) >= 5 then raise exception 'that''s as many edits as one message gets'; end if;
  insert into message_edits (message_id, body) values (m, msg.body);
  update messages set body = b, edited_at = now() where id = m;   -- the word filter runs on this update
  -- an unopened notification shows the new words
  update notifications set body = public.sticker_text(public.mention_text(b))
   where kind in ('message', 'mention') and link = '/chat/' || msg.thread_id and read_at is null
     and body is not distinct from public.sticker_text(public.mention_text(msg.body));
end $$;
revoke execute on function public.edit_message(uuid, text) from anon, public;
grant execute on function public.edit_message(uuid, text) to authenticated;

-- an edit goes through the automatic review like a new message does
drop trigger if exists mod_enqueue_edit on public.messages;
create trigger mod_enqueue_edit after update of body on public.messages for each row
  when (new.body is distinct from old.body and new.deleted_at is null and new.edited_at is not null)
  execute function public.mod_enqueue('message');

-- earlier versions go when the message is unsent
do $$
declare def text := pg_get_functiondef('public.unsend_message(uuid)'::regprocedure);
begin
  if position('delete from public.message_reactions where message_id = m;' in def) = 0 then raise exception 'unsend_message: line not found'; end if;
  execute replace(def, 'delete from public.message_reactions where message_id = m;', 'delete from public.message_reactions where message_id = m;
  insert into public.unsent_messages (message_id, user_id, thread_id, body, sent_at)
    select m, msg.sender_id, msg.thread_id, string_agg(e.body, '' → '' order by e.edited_at), msg.created_at from public.message_edits e where e.message_id = m having count(*) > 0
    on conflict (message_id) do update set body = excluded.body || '' → '' || public.unsent_messages.body;
  delete from public.message_edits where message_id = m;');
end $$;
