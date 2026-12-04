-- The org board, as in the prototype: officers post announcements (with an optional poll), save the dates and
-- recaps; each post can be for everyone, members only or the e-board; people react with emoji; and the org's
-- general channel gets a line saying something went up on the board.

alter table public.posts add column if not exists audience text not null default 'all' check (audience in ('all', 'members', 'officers'));
alter table public.posts add column if not exists meta jsonb not null default '{}';
alter table public.posts add column if not exists poll_options text[];

-- who can see a board post: everyone, the org's members, or its officers
create or replace function public.can_see_post(p public.posts) returns boolean
language sql stable security definer set search_path = public as $$
  select p.audience = 'all' or p.org_id is null
      or (p.audience = 'members' and exists (select 1 from public.org_members m where m.org_id = p.org_id and m.user_id = auth.uid() and m.status = 'active'))
      or (p.audience = 'officers' and public.is_org_officer(p.org_id))
$$;
drop policy if exists posts_audience on public.posts;
create policy posts_audience on public.posts as restrictive for select to authenticated using (public.can_see_post(posts));

-- polls on board posts
create table if not exists public.post_poll_votes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  option_idx smallint not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_poll_votes enable row level security;
drop policy if exists post_poll_votes_read on public.post_poll_votes;
create policy post_poll_votes_read on public.post_poll_votes for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
grant select on public.post_poll_votes to authenticated;

create or replace function public.vote_post_poll(p uuid, idx int) returns void
language plpgsql security definer set search_path = public as $$
declare po public.posts;
begin
  select * into po from public.posts where id = p and deleted_at is null;
  if po.id is null or po.poll_options is null or not public.can_see_post(po) then raise exception 'poll not found'; end if;
  if idx < 0 or idx >= array_length(po.poll_options, 1) then raise exception 'no such option'; end if;
  if exists (select 1 from public.post_poll_votes where post_id = p and user_id = auth.uid() and option_idx = idx) then
    delete from public.post_poll_votes where post_id = p and user_id = auth.uid();   -- tap again to take it back
  else
    insert into public.post_poll_votes (post_id, user_id, option_idx) values (p, auth.uid(), idx)
    on conflict (post_id, user_id) do update set option_idx = excluded.option_idx, created_at = now();
  end if;
end $$;

-- emoji reactions on posts (one per person, tap the same again to take it back)
create table if not exists public.post_reactions (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_reactions enable row level security;
drop policy if exists post_reactions_read on public.post_reactions;
create policy post_reactions_read on public.post_reactions for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
grant select on public.post_reactions to authenticated;

create or replace function public.react_post(p uuid, e text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.posts po where po.id = p and po.deleted_at is null and public.can_see_post(po)) then raise exception 'post not found'; end if;
  if e not in ('👍', '❤️', '😂', '🔥', '🎉', '😮', '👀', '🙌') then raise exception 'pick one of the reactions'; end if;
  if exists (select 1 from public.post_reactions where post_id = p and user_id = auth.uid() and emoji = e) then
    delete from public.post_reactions where post_id = p and user_id = auth.uid();
  else
    insert into public.post_reactions (post_id, user_id, emoji) values (p, auth.uid(), e)
    on conflict (post_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
end $$;

-- officers post to the board; the org's first channel gets a line about it
create or replace function public.post_to_board(o uuid, t text, b text, aud text default 'all', poll text[] default null, extra jsonb default '{}'::jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare org public.orgs; pid uuid; ch uuid; who text; m record;
begin
  select * into org from public.orgs where id = o;
  if org.id is null then raise exception 'org not found'; end if;
  if not public.is_org_officer(o) then raise exception 'only officers post to the board'; end if;
  if aud not in ('all', 'members', 'officers') then raise exception 'pick who sees it'; end if;
  if char_length(coalesce(trim(t), '')) < 1 and char_length(coalesce(trim(b), '')) < 1 then raise exception 'write something first'; end if;
  if poll is not null and (array_length(poll, 1) not between 2 and 6 or exists (select 1 from unnest(poll) x where char_length(trim(x)) not between 1 and 60)) then
    raise exception 'polls take 2 to 6 options of up to 60 characters';
  end if;
  insert into public.posts (school_id, author_id, org_id, kind, title, body, audience, poll_options, meta)
    values (org.school_id, auth.uid(), o, 'text', nullif(trim(t), ''), nullif(trim(coalesce(b, '')), ''), aud, poll, coalesce(extra, '{}'::jsonb))
    returning id into pid;
  select full_name into who from public.profiles where id = auth.uid();
  select id into ch from public.threads where org_id = o and kind = 'org_channel' and not coalesce(officers_only, false) order by created_at limit 1;
  -- members hear about it (officers only for e-board posts); their notification switches still apply
  for m in select om.user_id from public.org_members om
            where om.org_id = o and om.status = 'active' and om.user_id <> auth.uid()
              and (aud <> 'officers' or om.role <> 'member') loop
    perform public.notify(m.user_id, 'board', org.name || ' posted to the board', '/board/' || o, coalesce(nullif(trim(t), ''), left(trim(coalesce(b, '')), 120)));
  end loop;
  if ch is not null and aud <> 'officers' then
    perform public.system_message(ch, coalesce(who, 'an officer') || ' posted to the board',
      jsonb_build_object('type', 'board', 'post_id', pid, 'title', coalesce(nullif(trim(t), ''), left(trim(b), 80))));
  end if;
  return pid;
end $$;

revoke all on function public.vote_post_poll(uuid, int), public.react_post(uuid, text), public.post_to_board(uuid, text, text, text, text[], jsonb) from public, anon;
grant execute on function public.vote_post_poll(uuid, int), public.react_post(uuid, text), public.post_to_board(uuid, text, text, text, text[], jsonb) to authenticated;

-- chat reactions: the emoji set the app shows (old names stay valid)
alter table public.message_reactions drop constraint if exists message_reactions_reaction_check;
alter table public.message_reactions add constraint message_reactions_reaction_check check (reaction in ('like', 'love', 'laugh', 'wow', 'sad', 'yes', 'no', 'fire', 'party', 'eyes'));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.post_reactions, public.post_poll_votes; exception when others then null; end;
  end if;
end $$;
