-- Chat extras: reactions, unsend, polls, sharing events into chats, editing groups.

-- ---------- reactions ----------
create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  reaction   text not null check (reaction in ('like', 'love', 'laugh', 'wow', 'sad', 'yes', 'no')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_reactions enable row level security;
create policy reactions_read on public.message_reactions for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.is_thread_member(m.thread_id)));

-- one reaction per person per message; sending the same one again removes it
create or replace function public.react(m uuid, r text) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select thread_id into t from public.messages where id = m and deleted_at is null;
  if t is null or not public.is_thread_member(t) then raise exception 'message not found'; end if;
  if exists (select 1 from public.message_reactions where message_id = m and user_id = auth.uid() and reaction = r) then
    delete from public.message_reactions where message_id = m and user_id = auth.uid();
  else
    insert into public.message_reactions (message_id, user_id, reaction) values (m, auth.uid(), r)
    on conflict (message_id, user_id) do update set reaction = excluded.reaction, created_at = now();
  end if;
end $$;

-- ---------- unsend ----------
-- the old policy let senders rewrite any column of their messages; unsend is now the only edit
drop policy messages_unsend on public.messages;
create or replace function public.unsend_message(m uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.messages set deleted_at = now(), body = null, image_path = null, meta = '{}'::jsonb
   where id = m and sender_id = auth.uid() and kind <> 'system' and deleted_at is null;
  if not found then raise exception 'you can only unsend your own messages'; end if;
  delete from public.message_reactions where message_id = m;
end $$;

-- replies must point at a message in the same thread
create or replace function public.check_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reply_to is not null and not exists (select 1 from public.messages m where m.id = new.reply_to and m.thread_id = new.thread_id) then
    raise exception 'reply target is in another chat';
  end if;
  return new;
end $$;
create trigger check_reply before insert on public.messages for each row execute function public.check_reply();

-- ---------- polls ----------
create table public.polls (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.threads (id) on delete cascade,
  message_id uuid references public.messages (id) on delete cascade,
  question   text not null check (char_length(question) between 2 and 140),
  options    text[] not null check (array_length(options, 1) between 2 and 6),
  multi      boolean not null default false,
  closed_at  timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.poll_votes (
  poll_id    uuid not null references public.polls (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  option_idx smallint not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id, option_idx)
);
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;
create policy polls_read on public.polls for select to authenticated using (public.is_thread_member(thread_id));
create policy poll_votes_read on public.poll_votes for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and public.is_thread_member(p.thread_id)));

create or replace function public.create_poll(t uuid, question text, options text[], multi boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare p uuid := gen_random_uuid(); m uuid;
begin
  if not public.is_thread_member(t) then raise exception 'not in this chat'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if exists (select 1 from unnest(options) o where char_length(trim(o)) = 0 or char_length(o) > 60) then raise exception 'options need 1 to 60 characters'; end if;
  insert into public.messages (thread_id, sender_id, kind, body, meta)
  values (t, auth.uid(), 'share', question, jsonb_build_object('type', 'poll', 'poll_id', p)) returning id into m;
  insert into public.polls (id, thread_id, message_id, question, options, multi, created_by) values (p, t, m, question, options, multi, auth.uid());
  return p;
end $$;

create or replace function public.vote_poll(p uuid, idx int) returns void
language plpgsql security definer set search_path = public as $$
declare pl public.polls;
begin
  select * into pl from public.polls where id = p;
  if pl.id is null or not public.is_thread_member(pl.thread_id) then raise exception 'poll not found'; end if;
  if pl.closed_at is not null then raise exception 'this poll is closed'; end if;
  if idx < 0 or idx >= array_length(pl.options, 1) then raise exception 'no such option'; end if;
  if exists (select 1 from public.poll_votes where poll_id = p and user_id = auth.uid() and option_idx = idx) then
    delete from public.poll_votes where poll_id = p and user_id = auth.uid() and option_idx = idx;   -- tap again to take it back
  else
    if not pl.multi then delete from public.poll_votes where poll_id = p and user_id = auth.uid(); end if;
    insert into public.poll_votes (poll_id, user_id, option_idx) values (p, auth.uid(), idx);
  end if;
end $$;

create or replace function public.close_poll(p uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.polls set closed_at = now() where id = p and created_by = auth.uid() and closed_at is null;
  if not found then raise exception 'only the person who made the poll can close it'; end if;
end $$;

-- ---------- sharing an event into a chat ----------
create or replace function public.share_event(t uuid, e uuid) returns void
language plpgsql security definer set search_path = public as $$
declare title text;
begin
  if not public.is_thread_member(t) then raise exception 'not in this chat'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  select ev.title into title from public.events ev where ev.id = e and ev.school_id = public.my_school() and ev.visibility = 'campus' and ev.status <> 'draft';
  if title is null then raise exception 'only campus events can be shared'; end if;
  insert into public.messages (thread_id, sender_id, kind, body, meta)
  values (t, auth.uid(), 'share', title, jsonb_build_object('type', 'event', 'event_id', e));
end $$;

-- ---------- groups ----------
create or replace function public.rename_group(t uuid, title text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_thread_member(t) then raise exception 'not in this chat'; end if;
  if char_length(trim(title)) not between 1 and 40 then raise exception 'names are 1 to 40 characters'; end if;
  update public.threads set name = trim(title) where id = t and kind = 'group';
  if not found then raise exception 'only groups can be renamed'; end if;
  perform public.system_message(t, (select full_name from public.profiles where id = auth.uid()) || ' named the group ' || trim(title));
end $$;

create or replace function public.add_to_group(t uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_thread_member(t) or (select kind from public.threads where id = t) <> 'group' then raise exception 'not in this group'; end if;
  if not public.are_friends(auth.uid(), uid) then raise exception 'groups are friends only'; end if;
  if (select count(*) from public.thread_members where thread_id = t) >= 50 then raise exception 'groups hold 50 people'; end if;
  insert into public.thread_members (thread_id, user_id) values (t, uid) on conflict do nothing;
  if found then
    perform public.system_message(t, (select full_name from public.profiles where id = auth.uid()) || ' added ' || (select full_name from public.profiles where id = uid));
  end if;
end $$;

create or replace function public.leave_group(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select kind from public.threads where id = t) <> 'group' then raise exception 'only groups can be left'; end if;
  delete from public.thread_members where thread_id = t and user_id = auth.uid();
  if found then
    perform public.system_message(t, (select full_name from public.profiles where id = auth.uid()) || ' left');
  end if;
  delete from public.threads th where th.id = t and not exists (select 1 from public.thread_members where thread_id = t);
end $$;

grant select on public.message_reactions, public.polls, public.poll_votes to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.message_reactions, public.poll_votes;
  end if;
end $$;
