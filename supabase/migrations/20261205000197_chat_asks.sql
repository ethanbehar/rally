-- Asks in chats. In a group chat, people who show up late never scroll back; they only care whether anything needs
-- them. Anyone can turn a message of theirs into an ask: everyone else in the chat then sees it at the top until they
-- answer (done, can't, or a reply to it), the asker sees who has answered and can nudge the rest, and it ends when
-- everyone has answered or at the time the asker set.
-- Who has to answer: the people in the chat when it was asked (someone added later isn't on the hook).

create table if not exists public.chat_asks (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  message_id uuid not null unique references public.messages(id) on delete cascade,
  asker_id uuid not null references public.profiles(id) on delete cascade,
  ends_at timestamptz not null,
  closed_at timestamptz,
  nudged_at timestamptz,
  created_at timestamptz not null default now());
alter table public.chat_asks enable row level security;
create index if not exists chat_asks_thread on public.chat_asks (thread_id) where closed_at is null;

create table if not exists public.chat_ask_answers (
  ask_id uuid not null references public.chat_asks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  answer text not null check (answer in ('done', 'cant', 'replied')),
  at timestamptz not null default now(),
  primary key (ask_id, user_id));
alter table public.chat_ask_answers enable row level security;

-- the new kind of notification files under "messages & mentions" in settings
create or replace function public.notif_group(k text) returns text language sql immutable as $$
  select case
    when k in ('message', 'mention', 'thread_reply', 'ask') then 'messages'
    when k in ('friend', 'friend_request', 'friend_accepted') then 'friends'
    when k in ('event', 'event_update', 'comment', 'vote', 'free_food', 'guest', 'remind', 'going') then 'events'
    when k in ('org', 'org_invite', 'org_joined', 'org_approved', 'officer', 'election', 'rush', 'board', 'news', 'team', 'ra', 'incoming', 'dues') then 'orgs'
    when k in ('task', 'task_paid', 'task_review', 'task_claimed', 'booking', 'listing', 'money') then 'tasks'
    when k in ('potw', 'drop', 'quest', 'deal') then 'fun'
    else 'system' end
$$;

/** The people an ask is waiting on: in the chat when it was asked, still in it, not the asker, not answered. */
create or replace function public.ask_waiting_ids(a uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(tm.user_id), '{}') from chat_asks k
    join thread_members tm on tm.thread_id = k.thread_id and tm.joined_at <= k.created_at and tm.user_id <> k.asker_id and not tm.request
    join profiles p on p.id = tm.user_id and p.deleted_at is null and p.suspended_at is null
   where k.id = a and not exists (select 1 from chat_ask_answers x where x.ask_id = k.id and x.user_id = tm.user_id)
$$;

/** Closes an ask once nobody is left to answer, and tells the asker. */
create or replace function public.ask_settle(a uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k public.chat_asks; th public.threads;
begin
  select * into k from chat_asks where id = a;
  if k.id is null or k.closed_at is not null then return; end if;
  if cardinality(public.ask_waiting_ids(a)) = 0 then
    update chat_asks set closed_at = now() where id = a;
    select * into th from threads where id = k.thread_id;
    perform public.notify(k.asker_id, 'ask', 'everyone answered your ask' || case when th.name is not null then ' in ' || th.name else '' end,
      '/chat/' || k.thread_id, (select left(public.mention_text(body), 120) from messages where id = k.message_id));
  end if;
end $$;

/** Turn one of my messages into an ask. `ends` defaults to the end of tomorrow. */
create or replace function public.ask_make(m uuid, ends timestamptz default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); msg public.messages; th public.threads; a uuid; nm text; n int; u uuid;
begin
  select * into msg from messages where id = m and deleted_at is null;
  if msg.id is null then raise exception 'that message is gone'; end if;
  if msg.sender_id is distinct from me then raise exception 'you can only make your own messages into asks'; end if;
  select * into th from threads where id = msg.thread_id;
  if th.kind in ('dm', 'task') then raise exception 'asks are for group chats and channels'; end if;
  if th.class_year is not null or (th.home_id is not null and not public.is_mod()) then raise exception 'asks aren''t on in this chat'; end if;
  if th.kind = 'org_channel' and not public.is_org_officer(th.org_id) then raise exception 'in an org''s channels, officers make the asks'; end if;
  select count(*) into n from thread_members where thread_id = th.id and not request;
  if n < 2 then raise exception 'there''s nobody else here to ask'; end if;
  if n > 80 then raise exception 'this chat is too big for asks'; end if;
  if (select count(*) from chat_asks where asker_id = me and created_at > now() - interval '1 day') >= 10 then raise exception 'that''s a lot of asks for one day'; end if;
  ends := coalesce(ends, public.ask_default_end());
  if ends < now() + interval '10 minutes' then raise exception 'give people a bit longer than that'; end if;
  if ends > now() + interval '14 days' then ends := now() + interval '14 days'; end if;
  insert into chat_asks (thread_id, message_id, asker_id, ends_at, created_at) values (th.id, m, me, ends, msg.created_at)
    on conflict (message_id) do update set ends_at = excluded.ends_at, closed_at = null returning id into a;
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  foreach u in array public.ask_waiting_ids(a) loop
    if not exists (select 1 from thread_members where thread_id = th.id and user_id = u and muted) then
      perform public.notify(u, 'ask', nm || ' asked' || case when th.name is not null then ' in ' || case when th.kind = 'org_channel' then '#' || th.name else th.name end else '' end,
        '/chat/' || th.id, left(public.mention_text(msg.body), 140));
    end if;
  end loop;
  return a;
end $$;
/** The end of tomorrow, campus time (the schools are all on eastern time for now). */
create or replace function public.ask_default_end() returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'America/New_York') + interval '2 days' - interval '1 minute') at time zone 'America/New_York'
$$;

/** done, can't, or (from a reply) replied. Answering again changes your answer. */
create or replace function public.ask_answer(a uuid, ans text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k public.chat_asks;
begin
  select * into k from chat_asks where id = a;
  if k.id is null or not public.is_thread_member(k.thread_id) then raise exception 'that ask isn''t here anymore'; end if;
  if k.closed_at is not null or k.ends_at < now() then raise exception 'that ask has ended'; end if;
  if me = k.asker_id then raise exception 'it''s your ask'; end if;
  if ans not in ('done', 'cant', 'replied') then raise exception 'pick done or can''t'; end if;
  insert into chat_ask_answers (ask_id, user_id, answer) values (a, me, ans)
    on conflict (ask_id, user_id) do update set answer = excluded.answer, at = now();
  perform public.ask_settle(a);
end $$;

/** A reply to an ask (a message that answers it) counts as answering it. */
create or replace function public.ask_reply_counts() returns trigger
language plpgsql security definer set search_path = public as $$
declare k public.chat_asks;
begin
  if new.reply_to is null or new.sender_id is null then return new; end if;
  select * into k from chat_asks where message_id = new.reply_to and closed_at is null and ends_at > now();
  if k.id is null or k.asker_id = new.sender_id then return new; end if;
  insert into chat_ask_answers (ask_id, user_id, answer) values (k.id, new.sender_id, 'replied') on conflict do nothing;
  perform public.ask_settle(k.id);
  return new;
end $$;
drop trigger if exists ask_reply on public.messages;
create trigger ask_reply after insert on public.messages for each row execute function public.ask_reply_counts();

/** The asker gives the people who haven't answered a nudge. Once every three hours. */
create or replace function public.ask_nudge(a uuid) returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k public.chat_asks; th public.threads; nm text; u uuid; n int := 0;
begin
  select * into k from chat_asks where id = a;
  if k.id is null or k.asker_id is distinct from me then raise exception 'only whoever asked can nudge'; end if;
  if k.closed_at is not null or k.ends_at < now() then raise exception 'that ask has ended'; end if;
  if k.nudged_at > now() - interval '3 hours' then raise exception 'you nudged them a little while ago. give it a few hours'; end if;
  select * into th from threads where id = k.thread_id;
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  foreach u in array public.ask_waiting_ids(a) loop
    perform public.notify(u, 'ask', nm || ' is still waiting on you' || case when th.name is not null then ' in ' || th.name else '' end,
      '/chat/' || k.thread_id, (select left(public.mention_text(body), 140) from messages where id = k.message_id));
    n := n + 1;
  end loop;
  update chat_asks set nudged_at = now() where id = a;
  return n;
end $$;

/** The asker ends it early. */
create or replace function public.ask_end(a uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update chat_asks set closed_at = now() where id = a and asker_id = auth.uid() and closed_at is null;
  if not found then raise exception 'only whoever asked can end it'; end if;
end $$;

create or replace function public.ask_json(k public.chat_asks) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', k.id, 'thread_id', k.thread_id, 'message_id', k.message_id, 'ends_at', k.ends_at, 'created_at', k.created_at, 'nudged_at', k.nudged_at,
    'body', (select body from messages where id = k.message_id),
    'asker', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) from profiles p where p.id = k.asker_id),
    'mine', k.asker_id = auth.uid(),
    'my_answer', (select answer from chat_ask_answers where ask_id = k.id and user_id = auth.uid()),
    'need_me', auth.uid() = any (public.ask_waiting_ids(k.id)),
    'answered', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'answer', x.answer) order by x.at), '[]'::jsonb)
                   from chat_ask_answers x join profiles p on p.id = x.user_id where x.ask_id = k.id),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) order by p.full_name), '[]'::jsonb)
                  from profiles p where p.id = any (public.ask_waiting_ids(k.id))))
$$;

/** Open asks in a chat I'm in, oldest first. */
create or replace function public.thread_asks(t uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.ask_json(k) order by k.created_at), '[]'::jsonb) from chat_asks k
   where k.thread_id = t and public.is_thread_member(t) and k.closed_at is null and k.ends_at > now()
$$;

/** Every open ask waiting on me, for home's today strip and the marks in the chat list. Only chats at the school I'm looking at. */
create or replace function public.asks_waiting() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.ask_json(k) || jsonb_build_object('thread_name', coalesce(case when th.kind = 'org_channel' then '#' || th.name else th.name end, 'a group chat')) order by k.ends_at), '[]'::jsonb)
    from chat_asks k join threads th on th.id = k.thread_id
   where k.closed_at is null and k.ends_at > now() and th.school_id = public.my_school()
     and auth.uid() = any (public.ask_waiting_ids(k.id))
$$;

/** For "catch me up" on opening a busy chat: other people's messages since a time, and asks waiting on me. */
create or replace function public.thread_catchup(t uuid, since timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_thread_member(t) then jsonb_build_object(
    'messages', (select count(*) from messages m where m.thread_id = t and m.created_at > since and m.deleted_at is null and m.kind <> 'system' and m.sender_id is distinct from auth.uid()),
    'asks', (select count(*) from chat_asks k where k.thread_id = t and k.closed_at is null and k.ends_at > now() and auth.uid() = any (public.ask_waiting_ids(k.id)))) end
$$;

revoke execute on function public.ask_waiting_ids(uuid), public.ask_settle(uuid), public.ask_json(public.chat_asks), public.ask_reply_counts() from anon, public, authenticated;
revoke execute on function public.ask_make(uuid, timestamptz), public.ask_answer(uuid, text), public.ask_nudge(uuid), public.ask_end(uuid), public.thread_asks(uuid), public.asks_waiting(), public.thread_catchup(uuid, timestamptz), public.ask_default_end() from anon, public;
grant execute on function public.ask_make(uuid, timestamptz), public.ask_answer(uuid, text), public.ask_nudge(uuid), public.ask_end(uuid), public.thread_asks(uuid), public.asks_waiting(), public.thread_catchup(uuid, timestamptz), public.ask_default_end() to authenticated;
