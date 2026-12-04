-- Mentions in chats, and checklists anyone in a chat can tick off.
--
-- A mention is written into the message as <@user-id>; the app shows it as @first name. Someone you mention
-- hears about it even when the chat is muted or already has a notification waiting.

create or replace function public.mention_text(body text) returns text
language plpgsql stable security definer set search_path = public as $$
declare out text := body; m text[];
begin
  if body is null or position('<@' in body) = 0 then return body; end if;
  for m in select regexp_matches(body, '<@([0-9a-f-]{36})>', 'g') loop
    out := replace(out, '<@' || m[1] || '>', '@' || coalesce((select split_part(full_name, ' ', 1) from public.profiles where id = m[1]::uuid), 'someone'));
  end loop;
  return out;
end $$;

create or replace function public.notify_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare th public.threads; who text; label text; m record; txt text; tagged uuid[] := '{}';
begin
  if new.sender_id is null or new.kind = 'system' then return new; end if;
  select * into th from public.threads where id = new.thread_id;
  if th.kind = 'task' then return new; end if;
  select full_name into who from public.profiles where id = new.sender_id;
  txt := case new.kind when 'photo' then 'sent a photo' when 'share' then coalesce(new.body, 'shared something') else public.mention_text(new.body) end;
  -- people mentioned by name: always told, wherever the chat is (class spaces and dorm channels included)
  if new.kind = 'text' and new.body is not null and position('<@' in new.body) > 0 then
    select coalesce(array_agg(distinct x[1]::uuid), '{}') into tagged from regexp_matches(new.body, '<@([0-9a-f-]{36})>', 'g') x;
    for m in select tm.user_id from public.thread_members tm
              where tm.thread_id = new.thread_id and tm.user_id = any (tagged) and tm.user_id <> new.sender_id
                and not public.is_blocked_between(tm.user_id, new.sender_id) loop
      perform public.notify(m.user_id, 'mention', who || ' mentioned you' || case when th.kind = 'dm' then '' else ' in ' || coalesce(case when th.kind = 'org_channel' then '#' || th.name else th.name end, 'a group') end,
        '/chat/' || new.thread_id, txt);
    end loop;
  end if;
  if th.class_year is not null then return new; end if;
  if th.home_id is not null and not th.ra_only then return new; end if;
  label := case when th.kind = 'dm' then who
                when th.home_id is not null then 'your RA · ' || (select name from public.homes where id = th.home_id)
                else who || ' in ' || coalesce(th.name, 'a group') end;
  for m in select tm.user_id from public.thread_members tm
            where tm.thread_id = new.thread_id and tm.user_id <> new.sender_id and not tm.muted
              and not (tm.user_id = any (tagged))
              and not public.is_blocked_between(tm.user_id, new.sender_id)
              and not exists (select 1 from public.notifications n where n.user_id = tm.user_id and n.kind = 'message'
                               and n.link = '/chat/' || new.thread_id and n.read_at is null) loop
    perform public.notify(m.user_id, 'message', label, '/chat/' || new.thread_id, txt);
  end loop;
  return new;
end $$;

-- opening a chat clears its mentions too
create or replace function public.mark_read(t uuid) returns void
language sql security definer set search_path = public as $$
  update public.thread_members set last_read_at = now() where thread_id = t and user_id = auth.uid();
  update public.notifications set read_at = now() where user_id = auth.uid() and kind in ('message', 'mention') and link = '/chat/' || t and read_at is null;
$$;

-- ---------- checklists ----------
create table public.checklists (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.threads (id) on delete cascade,
  message_id uuid references public.messages (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 80),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.checklist_items (
  id           uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists (id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 120),
  position     int not null default 0,
  assignee     uuid references public.profiles (id) on delete set null,
  done_by      uuid references public.profiles (id) on delete set null,
  done_at      timestamptz,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index checklist_items_list on public.checklist_items (checklist_id, position);
alter table public.checklists enable row level security;
alter table public.checklist_items enable row level security;
create policy checklists_read on public.checklists for select to authenticated using (public.is_thread_member(thread_id));
create policy checklist_items_read on public.checklist_items for select to authenticated
  using (exists (select 1 from public.checklists l where l.id = checklist_id and public.is_thread_member(l.thread_id)));
grant select on public.checklists, public.checklist_items to authenticated;

create or replace function public.create_checklist(t uuid, title text, items text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare l uuid := gen_random_uuid(); m uuid; i int := 0; it text;
begin
  if not public.is_thread_member(t) then raise exception 'not in this chat'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if char_length(trim(title)) = 0 then raise exception 'give the list a name'; end if;
  if coalesce(array_length(items, 1), 0) > 40 then raise exception 'lists hold 40 things'; end if;
  insert into public.messages (thread_id, sender_id, kind, body, meta)
  values (t, auth.uid(), 'share', trim(title), jsonb_build_object('type', 'checklist', 'checklist_id', l)) returning id into m;
  insert into public.checklists (id, thread_id, message_id, title, created_by) values (l, t, m, trim(title), auth.uid());
  foreach it in array coalesce(items, '{}') loop
    if char_length(trim(it)) between 1 and 120 then
      insert into public.checklist_items (checklist_id, body, position, created_by) values (l, trim(it), i, auth.uid());
      i := i + 1;
    end if;
  end loop;
  return l;
end $$;

create or replace function public.checklist_add(l uuid, body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cl public.checklists; id_ uuid;
begin
  select * into cl from public.checklists where id = l;
  if cl.id is null or not public.is_thread_member(cl.thread_id) then raise exception 'list not found'; end if;
  if char_length(trim(body)) not between 1 and 120 then raise exception 'items are 1 to 120 characters'; end if;
  if (select count(*) from public.checklist_items where checklist_id = l) >= 40 then raise exception 'lists hold 40 things'; end if;
  insert into public.checklist_items (checklist_id, body, position, created_by)
  values (l, trim(body), coalesce((select max(position) + 1 from public.checklist_items where checklist_id = l), 0), auth.uid()) returning id into id_;
  return id_;
end $$;

-- tick it off, or untick it
create or replace function public.checklist_toggle(i uuid) returns void
language plpgsql security definer set search_path = public as $$
declare it public.checklist_items;
begin
  select ci.* into it from public.checklist_items ci join public.checklists l on l.id = ci.checklist_id where ci.id = i and public.is_thread_member(l.thread_id);
  if it.id is null then raise exception 'not found'; end if;
  if it.done_at is null then update public.checklist_items set done_at = now(), done_by = auth.uid() where id = i;
  else update public.checklist_items set done_at = null, done_by = null where id = i; end if;
end $$;

-- who's on it (anyone in the chat, or nobody)
create or replace function public.checklist_assign(i uuid, who uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.checklists;
begin
  select cl.* into l from public.checklist_items ci join public.checklists cl on cl.id = ci.checklist_id where ci.id = i;
  if l.id is null or not public.is_thread_member(l.thread_id) then raise exception 'not found'; end if;
  if who is not null and not exists (select 1 from public.thread_members where thread_id = l.thread_id and user_id = who) then raise exception 'they are not in this chat'; end if;
  update public.checklist_items set assignee = who where id = i;
end $$;

create or replace function public.checklist_remove(i uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.checklist_items ci using public.checklists l
   where ci.id = i and l.id = ci.checklist_id and public.is_thread_member(l.thread_id);
end $$;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.checklist_items;
  end if;
end $$;
