-- 1. Unsending works for 15 minutes after sending (like a phone's messages, a little longer). After that it stays, so
--    something sent to hurt someone can't vanish before they report it. An unsent message leaves a line where it was:
--    "Ethan unsent a message". A private copy is kept for 30 days in case it's reported, readable by no one in the app.
-- 2. "Ethan pinned a message" knows which message, so tapping the line goes to it.
-- 3. Making an earlier message an ask (holding it, not typing "everyone:") puts a line in the chat saying so.

create table if not exists public.unsent_messages (
  message_id uuid primary key references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  thread_id uuid not null references public.threads(id) on delete cascade,
  body text, image_path text, sent_at timestamptz not null, unsent_at timestamptz not null default now());
alter table public.unsent_messages enable row level security;   -- no policies: nothing in the app reads it

create or replace function public.unsend_message(m uuid) returns void
language plpgsql security definer set search_path = public as $$
declare msg public.messages;
begin
  select * into msg from public.messages where id = m and sender_id = auth.uid() and kind <> 'system' and deleted_at is null;
  if msg.id is null then raise exception 'you can only unsend your own messages'; end if;
  if msg.created_at < now() - interval '15 minutes' then raise exception 'messages can be unsent for 15 minutes after sending'; end if;
  insert into public.unsent_messages (message_id, user_id, thread_id, body, image_path, sent_at)
  values (msg.id, msg.sender_id, msg.thread_id, msg.body, msg.image_path, msg.created_at) on conflict do nothing;
  update public.messages set deleted_at = now(), body = null, image_path = null, meta = jsonb_build_object('unsent', true) where id = m;
  delete from public.message_reactions where message_id = m;
  -- a notification that hasn't been opened yet stops quoting it
  update public.notifications set body = 'unsent a message'
   where kind in ('message', 'mention') and link = '/chat/' || msg.thread_id and read_at is null and created_at >= msg.created_at - interval '5 seconds'
     and body is not distinct from public.sticker_text(public.mention_text(msg.body));
end $$;

create or replace function public.unsent_purge() returns void
language sql security definer set search_path = public as $$
  delete from public.unsent_messages where unsent_at < now() - interval '30 days';
$$;
revoke execute on function public.unsent_purge() from anon, public, authenticated;
do $$ begin
  perform cron.schedule('rally-unsent-purge', '41 4 * * *', 'select public.unsent_purge()');
exception when others then null;   -- no scheduler here (a test database)
end $$;

-- pin and ask lines carry the message they point at, so the app can go to it
do $$
declare def text;
begin
  def := pg_get_functiondef('public.pin_message(uuid,boolean)'::regprocedure);
  if position(' pinned a message'');' in def) = 0 then raise exception 'pin_message: line not found'; end if;
  execute replace(def, ' pinned a message'');', ' pinned a message'', jsonb_build_object(''type'', ''pin'', ''message_id'', m));');

  def := pg_get_functiondef('public.ask_make(uuid,timestamptz)'::regprocedure);
  if position('select split_part(full_name, '' '', 1) into nm from profiles where id = me;' in def) = 0 then raise exception 'ask_make: name line not found'; end if;
  execute replace(def, 'select split_part(full_name, '' '', 1) into nm from profiles where id = me;',
    'select split_part(full_name, '' '', 1) into nm from profiles where id = me;
  -- an older message turned into an ask: say so in the chat, with a way to it
  if (select count(*) from messages x where x.thread_id = th.id and x.created_at > msg.created_at and x.deleted_at is null) >= 3 then
    perform public.system_message(th.id, nm || '' made an earlier message an ask'', jsonb_build_object(''type'', ''ask'', ''message_id'', m));
  end if;');
end $$;
