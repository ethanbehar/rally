-- Threads: a kind of channel where each conversation has a title and its own replies, like a forum.
-- Good for things that come up again and again in a big space: rides, gear, housing questions. A thread with no
-- replies for a week archives itself. Orgs can add a threads channel; every home space gets one.

alter table public.threads add column if not exists forum boolean not null default false;

create table if not exists public.forum_posts (
  id            uuid primary key default gen_random_uuid(),
  thread_id     uuid not null references public.threads (id) on delete cascade,
  author_id     uuid references public.profiles (id) on delete set null,
  title         text not null check (char_length(title) between 2 and 120),
  body          text check (char_length(body) <= 2000),
  replies       int not null default 0,
  last_reply_at timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create index if not exists forum_posts_thread on public.forum_posts (thread_id, last_reply_at desc);
create table if not exists public.forum_replies (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.forum_posts (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists forum_replies_post on public.forum_replies (post_id, created_at);
alter table public.forum_posts enable row level security;
alter table public.forum_replies enable row level security;
drop policy if exists forum_posts_read on public.forum_posts;
create policy forum_posts_read on public.forum_posts for select to authenticated using (public.is_thread_member(thread_id));
drop policy if exists forum_replies_read on public.forum_replies;
create policy forum_replies_read on public.forum_replies for select to authenticated
  using (exists (select 1 from public.forum_posts p where p.id = post_id and public.is_thread_member(p.thread_id)));
grant select on public.forum_posts, public.forum_replies to authenticated;

create or replace function public.start_forum_post(t uuid, title text, body text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare th public.threads; pid uuid;
begin
  select * into th from public.threads where id = t;
  if th.id is null or not th.forum or not public.is_thread_member(t) then raise exception 'not in this space'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if (select count(*) from public.forum_posts where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then raise exception 'that''s a lot of threads · try again in a bit'; end if;
  insert into public.forum_posts (thread_id, author_id, title, body) values (t, auth.uid(), trim(title), nullif(trim(coalesce(body, '')), '')) returning id into pid;
  update public.threads set last_message_at = now() where id = t;
  return pid;
end $$;

create or replace function public.reply_forum_post(p uuid, body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare po public.forum_posts; rid uuid; who text;
begin
  select * into po from public.forum_posts where id = p and deleted_at is null;
  if po.id is null or not public.is_thread_member(po.thread_id) then raise exception 'thread not found'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  insert into public.forum_replies (post_id, author_id, body) values (p, auth.uid(), trim(body)) returning id into rid;
  update public.forum_posts set replies = replies + 1, last_reply_at = now() where id = p;
  update public.threads set last_message_at = now() where id = po.thread_id;
  -- whoever started it hears about replies (one waiting notification at a time)
  if po.author_id is not null and po.author_id <> auth.uid()
     and not exists (select 1 from public.notifications n where n.user_id = po.author_id and n.kind = 'thread_reply' and n.link = '/chat/' || po.thread_id || '?post=' || p and n.read_at is null) then
    select full_name into who from public.profiles where id = auth.uid();
    perform public.notify(po.author_id, 'thread_reply', coalesce(split_part(who, ' ', 1), 'someone') || ' replied to ' || po.title, '/chat/' || po.thread_id || '?post=' || p, left(trim(body), 140));
  end if;
  return rid;
end $$;

create or replace function public.remove_forum_post(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare po public.forum_posts; th public.threads;
begin
  select * into po from public.forum_posts where id = p;
  select * into th from public.threads where id = po.thread_id;
  if po.id is null or not (po.author_id = auth.uid() or (th.org_id is not null and public.is_org_officer(th.org_id)) or (th.home_id is not null and public.is_home_ra(th.home_id))) then raise exception 'only whoever started it can remove it'; end if;
  update public.forum_posts set deleted_at = now() where id = p;
end $$;

-- officers add a threads channel to their org (rides, gear, questions)
create or replace function public.create_forum_channel(o uuid, channel_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  tid := public.create_org_channel(o, channel_name, false);
  update public.threads set forum = true where id = tid;
  return tid;
end $$;

-- every home space gets a threads channel (new homes too)
create or replace function public.home_channels(h uuid) returns void
language plpgsql security definer set search_path = public as $$
declare hm public.homes; a text;
begin
  select * into hm from public.homes where id = h;
  if exists (select 1 from public.threads where home_id = h) then return; end if;
  if hm.kind = 'hall' then
    insert into public.threads (school_id, kind, name, home_id, ra_only) values
      (hm.school_id, 'group', 'announcements', h, true),
      (hm.school_id, 'group', 'general', h, false),
      (hm.school_id, 'group', 'lost & found', h, false);
  else
    insert into public.threads (school_id, kind, name, home_id) values (hm.school_id, 'group', 'general', h);
    foreach a in array hm.areas loop
      insert into public.threads (school_id, kind, name, home_id) values (hm.school_id, 'group', a, h);
    end loop;
  end if;
  insert into public.threads (school_id, kind, name, home_id, forum) values (hm.school_id, 'group', 'threads', h, true);
end $$;
revoke execute on function public.home_channels(uuid) from authenticated, anon, public;

do $$
declare h record; tid uuid;
begin
  for h in select distinct t.home_id, t.school_id from public.threads t where t.home_id is not null
            and not exists (select 1 from public.threads f where f.home_id = t.home_id and f.forum) loop
    insert into public.threads (school_id, kind, name, home_id, forum) values (h.school_id, 'group', 'threads', h.home_id, true) returning id into tid;
    insert into public.thread_members (thread_id, user_id) select tid, m.user_id from public.home_members m where m.home_id = h.home_id on conflict do nothing;
  end loop;
end $$;

revoke all on function public.start_forum_post(uuid, text, text), public.reply_forum_post(uuid, text), public.remove_forum_post(uuid), public.create_forum_channel(uuid, text) from public, anon;
grant execute on function public.start_forum_post(uuid, text, text), public.reply_forum_post(uuid, text), public.remove_forum_post(uuid), public.create_forum_channel(uuid, text) to authenticated;
