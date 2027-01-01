-- A creator page can belong to more than one person (a band is five), people can follow one, and it can post.
alter table public.creators add column if not exists show_owner boolean not null default true;
create table if not exists public.creator_people (
  creator_id uuid not null references public.creators(user_id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text check (char_length(role) <= 40),
  status text not null default 'asked' check (status in ('asked', 'in')),
  created_at timestamptz not null default now(),
  primary key (creator_id, user_id)
);
create index if not exists creator_people_user on public.creator_people (user_id);
create table if not exists public.creator_follows (
  creator_id uuid not null references public.creators(user_id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (creator_id, user_id)
);
create index if not exists creator_follows_user on public.creator_follows (user_id);
alter table public.creator_people enable row level security;
alter table public.creator_follows enable row level security;
revoke all on public.creator_people, public.creator_follows from anon, authenticated;

-- whose page is being changed: yours, or one you've said yes to being part of
create or replace function public.creator_acting(owner uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if owner is null or owner = auth.uid() then return auth.uid(); end if;
  if exists (select 1 from creator_people where creator_id = owner and user_id = auth.uid() and status = 'in') then return owner; end if;
  raise exception 'this page isn''t yours to change';
end $$;
revoke all on function public.creator_acting(uuid) from public, anon;
grant execute on function public.creator_acting(uuid) to authenticated;

-- the three things that change a page take whose page it is
do $$
declare d text;
begin
  d := pg_get_functiondef('public.creator_save(jsonb)'::regprocedure);
  d := replace(d, 'creator_save(patch jsonb)', 'creator_save(patch jsonb, owner uuid default null)');
  d := replace(d, 'declare me uuid := auth.uid();', 'declare me uuid := public.creator_acting(owner);');
  d := replace(d, 'photo_path = case when patch ? ''photo_path''', 'show_owner = case when patch ? ''show_owner'' and me = auth.uid() then (patch->>''show_owner'')::boolean else creators.show_owner end,
    photo_path = case when patch ? ''photo_path''');
  if d not like '%creator_acting(owner)%' or d not like '%show_owner = case%' then raise exception 'creator_save changed shape'; end if;
  drop function public.creator_save(jsonb);
  execute d;
  d := pg_get_functiondef('public.creator_set_date(date)'::regprocedure);
  d := replace(d, 'creator_set_date(day date)', 'creator_set_date(day date, owner uuid default null)');
  d := replace(d, 'declare me uuid := auth.uid();', 'declare me uuid := public.creator_acting(owner);');
  if d not like '%creator_acting(owner)%' then raise exception 'creator_set_date changed shape'; end if;
  drop function public.creator_set_date(date);
  execute d;
  d := pg_get_functiondef('public.creator_page(text, uuid)'::regprocedure);
  d := replace(d, '''mine'', p.id = auth.uid(),', '''mine'', p.id = auth.uid(),
    ''can_edit'', p.id = auth.uid() or exists (select 1 from creator_people x where x.creator_id = p.id and x.user_id = auth.uid() and x.status = ''in''),
    ''asked'', exists (select 1 from creator_people x where x.creator_id = p.id and x.user_id = auth.uid() and x.status = ''asked''),
    ''show_owner'', c.show_owner,
    ''following'', exists (select 1 from creator_follows f where f.creator_id = p.id and f.user_id = auth.uid()),
    ''followers'', (select count(*) from creator_follows f where f.creator_id = p.id),
    ''people'', public.creator_people_of(p.id),
    ''posts'', public.creator_posts_of(p.id),');
  d := replace(d, '(c.active or p.id = auth.uid())', '(c.active or p.id = auth.uid() or exists (select 1 from creator_people x where x.creator_id = p.id and x.user_id = auth.uid()))');
  if d not like '%can_edit%' or d not like '%x.user_id = auth.uid()))%' then raise exception 'creator_page changed shape'; end if;
  -- who's behind it: only people who said yes, and the owner unless they'd rather not be named. whoever runs the
  -- page also sees who hasn't answered
  create or replace function public.creator_people_of(o uuid) returns jsonb language sql stable security definer set search_path = public as $f$
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name, 'avatar_path', x.avatar_path, 'role', x.role, 'owner', x.owner, 'waiting', x.waiting) order by x.owner desc, x.waiting, x.at), '[]'::jsonb) from (
      select p.id, p.full_name, p.avatar_path, null::text as role, true as owner, false as waiting, c.updated_at as at from creators c join profiles p on p.id = c.user_id
        where c.user_id = o and p.deleted_at is null and (c.show_owner or o = auth.uid())
      union all
      select p.id, p.full_name, p.avatar_path, x.role, false, x.status = 'asked', x.created_at from creator_people x join profiles p on p.id = x.user_id
        where x.creator_id = o and p.deleted_at is null and (x.status = 'in' or o = auth.uid())) x $f$;
  create or replace function public.creator_posts_of(o uuid) returns jsonb language sql stable security definer set search_path = public as $f$
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'body', x.body, 'image_paths', x.image_paths, 'created_at', x.created_at) order by x.created_at desc), '[]'::jsonb)
    from (select * from posts where meta -> 'creator' ->> 'id' = o::text and deleted_at is null order by created_at desc limit 6) x $f$;
  execute d;
end $$;
revoke all on function public.creator_people_of(uuid), public.creator_posts_of(uuid) from public, anon, authenticated;
revoke all on function public.creator_save(jsonb, uuid), public.creator_set_date(date, uuid) from public, anon;
grant execute on function public.creator_save(jsonb, uuid), public.creator_set_date(date, uuid) to authenticated;
create index if not exists posts_creator on public.posts ((meta -> 'creator' ->> 'id'), created_at desc) where meta ? 'creator';

-- every page you can change: your own, and the ones you're part of
create or replace function public.creator_pages_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('owner', c.user_id = auth.uid(), 'shown_name', coalesce(c.name, p.full_name), 'shown_photo', coalesce(c.photo_path, p.avatar_path)) order by (c.user_id = auth.uid()) desc, c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.user_id = auth.uid() or exists (select 1 from creator_people x where x.creator_id = c.user_id and x.user_id = auth.uid() and x.status = 'in') $$;
-- the pages someone is behind, for their profile
create or replace function public.creator_pages_of(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.user_id, 'handle', c.handle, 'kind', c.kind, 'name', coalesce(c.name, p.full_name), 'photo', coalesce(c.photo_path, p.avatar_path),
      'role', (select x.role from creator_people x where x.creator_id = c.user_id and x.user_id = u)) order by c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.active and p.deleted_at is null and ((c.user_id = u and (c.show_owner or u = auth.uid())) or exists (select 1 from creator_people x where x.creator_id = c.user_id and x.user_id = u and x.status = 'in'))
    and not public.is_blocked_between(auth.uid(), u) $$;

create or replace function public.creator_people_add(u uuid, role text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c creators; nm text; fresh boolean;
begin
  select * into c from creators where user_id = me;
  if c.user_id is null then raise exception 'make your page first'; end if;
  if u = me then raise exception 'you''re already on it'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if not exists (select 1 from profiles where id = u and deleted_at is null) or public.is_blocked_between(me, u) then raise exception 'that person isn''t here'; end if;
  if (select count(*) from creator_people where creator_id = me) >= 12 and not exists (select 1 from creator_people where creator_id = me and user_id = u) then raise exception 'up to 12 people'; end if;
  select not exists (select 1 from creator_people where creator_id = me and user_id = u) into fresh;
  insert into creator_people (creator_id, user_id, role) values (me, u, nullif(left(btrim(coalesce(creator_people_add.role, '')), 40), ''))
    on conflict (creator_id, user_id) do update set role = excluded.role;
  if fresh then
    select coalesce(c.name, full_name) into nm from profiles where id = me;
    perform public.notify(u, 'creator_invite', 'are you part of ' || nm || '?', '/c/' || c.handle, 'say yes and your name goes on the page, and you can change it and post as it');
  end if;
end $$;
create or replace function public.creator_people_answer(owner uuid, yes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if yes then update creator_people set status = 'in' where creator_id = owner and user_id = auth.uid();
    if not found then raise exception 'nobody asked you to join this one'; end if;
    perform public.notify(owner, 'creator_invite', (select split_part(full_name, ' ', 1) from profiles where id = auth.uid()) || ' is on your page now', '/c/' || (select handle from creators where user_id = owner), null);
  else delete from creator_people where creator_id = owner and user_id = auth.uid(); end if;
end $$;
create or replace function public.creator_people_remove(u uuid) returns void
language sql security definer set search_path = public as $$ delete from creator_people where creator_id = auth.uid() and user_id = u $$;

create or replace function public.creator_follow(owner uuid, yes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if yes then
    if public.is_blocked_between(auth.uid(), owner) then raise exception 'that page isn''t here'; end if;
    insert into creator_follows (creator_id, user_id) values (owner, auth.uid()) on conflict do nothing;
  else delete from creator_follows where creator_id = owner and user_id = auth.uid(); end if;
end $$;

-- told once per thing, and at most three times a day from one page, so following someone never turns into noise
create or replace function public.creator_tell(o uuid, t text, l text, b text) returns void
language plpgsql security definer set search_path = public as $$
declare r record; h text := (select handle from creators where user_id = o);
begin
  for r in select f.user_id from creator_follows f where f.creator_id = o and f.user_id is distinct from auth.uid() and not public.is_blocked_between(f.user_id, o)
      and (select count(*) from notifications n where n.user_id = f.user_id and n.kind = 'creator_post' and n.body like '@' || h || '%' and n.created_at > now() - interval '1 day') < 3 loop
    perform public.notify(r.user_id, 'creator_post', t, l, '@' || h || coalesce(' · ' || nullif(left(b, 120), ''), ''));
  end loop;
end $$;
revoke all on function public.creator_tell(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.creator_post(owner uuid, body text, images text[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare o uuid := public.creator_acting(owner); c creators; id uuid; s uuid; words text := nullif(btrim(coalesce(creator_post.body, '')), '');
begin
  select * into c from creators where user_id = o;
  if c.user_id is null then raise exception 'make your page first'; end if;
  if not c.active then raise exception 'your page is hidden. show it first'; end if;
  if public.is_limited() then raise exception 'rally opens in january. posting starts then'; end if;
  if words is null and coalesce(array_length(images, 1), 0) = 0 then raise exception 'say something or add a photo'; end if;
  if coalesce(array_length(images, 1), 0) > 6 then raise exception 'up to 6 photos'; end if;
  if exists (select 1 from unnest(images) x where x !~ '^[\w-]+/[\w./-]+$') then raise exception 'that photo didn''t come through'; end if;
  if (select count(*) from posts p where p.meta -> 'creator' ->> 'id' = o::text and p.created_at > now() - interval '1 day') >= 6 then raise exception 'six posts a day is the most'; end if;
  select school_id into s from profiles where profiles.id = o;
  perform set_config('rally.creator_post', 'on', true);
  insert into posts (school_id, author_id, kind, body, image_paths, meta) values (s, auth.uid(), 'text', words, coalesce(images, '{}'), jsonb_build_object('creator', public.creator_card_of(o) || jsonb_build_object('id', o))) returning posts.id into id;
  perform set_config('rally.creator_post', '', true);
  perform public.creator_tell(o, (public.creator_card_of(o) ->> 'name') || ' posted', '/post/' || id, words);
  return id;
end $$;
-- a post can only say it's from a page if it came through the door above
create or replace function public.posts_creator_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('rally.creator_post', true), '') = 'on' then return new; end if;
  if tg_op = 'INSERT' then new.meta := coalesce(new.meta, '{}'::jsonb) - 'creator';
  elsif (new.meta -> 'creator') is distinct from (old.meta -> 'creator') then
    new.meta := (coalesce(new.meta, '{}'::jsonb) - 'creator') || case when old.meta ? 'creator' then jsonb_build_object('creator', old.meta -> 'creator') else '{}'::jsonb end;
  end if;
  return new;
end $$;
drop trigger if exists posts_creator_guard on public.posts;
create trigger posts_creator_guard before insert or update of meta on public.posts for each row execute function public.posts_creator_guard();

-- a show someone follows gets announced too
create or replace function public.creator_show_tell() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.as_creator and new.visibility = 'campus' and new.status = 'scheduled' and new.starts_at > now() and (new.publish_at is null or new.publish_at <= now()) then
    perform public.creator_tell(new.host_user_id, (public.creator_card_of(new.host_user_id) ->> 'name') || ': ' || new.title, '/event/' || new.id, coalesce(new.location_name, ''));
  end if;
  return null;
end $$;
drop trigger if exists creator_show_tell on public.events;
create trigger creator_show_tell after insert on public.events for each row execute function public.creator_show_tell();

revoke all on function public.creator_pages_mine(), public.creator_pages_of(uuid), public.creator_people_add(uuid, text), public.creator_people_answer(uuid, boolean), public.creator_people_remove(uuid), public.creator_follow(uuid, boolean), public.creator_post(uuid, text, text[]) from public, anon;
grant execute on function public.creator_pages_mine(), public.creator_pages_of(uuid), public.creator_people_add(uuid, text), public.creator_people_answer(uuid, boolean), public.creator_people_remove(uuid), public.creator_follow(uuid, boolean), public.creator_post(uuid, text, text[]) to authenticated;
notify pgrst, 'reload schema';
