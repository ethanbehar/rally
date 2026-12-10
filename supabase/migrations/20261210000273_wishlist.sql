-- The student wishlist: campus problems and ideas students post and upvote ("the library closes too early",
-- "a shuttle to the train station"). Posts can be anonymous to everyone but mods. People campus mods mark as
-- officials or candidates (with a label, "running for Grand Marshal", "student senate") can adopt a wish, and the
-- wish then shows who took it on and their updates. Mods set the status (open → adopted → in progress → done, or
-- not happening). Rally never picks a side: adopting is open to every official/candidate the same way.
create table if not exists public.wishes (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default public.my_school() references public.schools (id),
  author_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 4 and 100),
  body       text check (char_length(body) <= 600),
  category   text not null default 'other' check (category in ('academics', 'housing', 'food', 'safety', 'clubs', 'getting around', 'money', 'other')),
  anon       boolean not null default true,
  status     text not null default 'open' check (status in ('open', 'adopted', 'in progress', 'done', 'not happening')),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists wishes_school on public.wishes (school_id, created_at desc);
alter table public.wishes enable row level security;
create table if not exists public.wish_votes (wish_id uuid references public.wishes (id) on delete cascade, user_id uuid references public.profiles (id) on delete cascade, created_at timestamptz not null default now(), primary key (wish_id, user_id));
alter table public.wish_votes enable row level security;
-- who may adopt: campus mods add them, with the label everyone sees
create table if not exists public.wish_officials (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  school_id  uuid not null references public.schools (id),
  label      text not null check (char_length(label) between 2 and 40),
  until      timestamptz,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.wish_officials enable row level security;
create table if not exists public.wish_adoptions (
  wish_id    uuid references public.wishes (id) on delete cascade,
  user_id    uuid references public.profiles (id) on delete cascade,
  label      text not null,
  note       text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (wish_id, user_id)
);
alter table public.wish_adoptions enable row level security;
create table if not exists public.wish_updates (
  id         uuid primary key default gen_random_uuid(),
  wish_id    uuid not null references public.wishes (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 600),
  status     text,
  created_at timestamptz not null default now()
);
alter table public.wish_updates enable row level security;

create or replace function public.wish_official_label(u uuid) returns text language sql stable security definer set search_path = public as $$
  select label from wish_officials where user_id = u and school_id = public.my_school() and (until is null or until > now())
$$;

create or replace function public.wish_card(w wishes) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', w.id, 'title', w.title, 'body', w.body, 'category', w.category, 'status', w.status, 'at', w.created_at,
    'votes', (select count(*) from wish_votes v where v.wish_id = w.id), 'voted', exists (select 1 from wish_votes v where v.wish_id = w.id and v.user_id = auth.uid()),
    'mine', w.author_id = auth.uid(),
    'by', case when w.anon then null else (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) from profiles p where p.id = w.author_id) end,
    'adopted_by', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'label', a.label) order by a.created_at)
        from wish_adoptions a join profiles p on p.id = a.user_id where a.wish_id = w.id), '[]'),
    'updates', (select count(*) from wish_updates u where u.wish_id = w.id))
$$;

create or replace function public.wishes_list(sort_ text default 'top') returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'me_label', public.wish_official_label(auth.uid()),
    'wishes', coalesce((select jsonb_agg(public.wish_card(w) order by
        case when sort_ = 'new' then extract(epoch from w.created_at) else 0 end desc,
        case when sort_ <> 'new' then (select count(*) from wish_votes v where v.wish_id = w.id) else 0 end desc, w.created_at desc)
      from wishes w where w.school_id = public.my_school() and not w.hidden
        and (sort_ <> 'adopted' or exists (select 1 from wish_adoptions a where a.wish_id = w.id))
        and (sort_ = 'done' or w.status <> 'done' or sort_ = 'all') and (sort_ <> 'done' or w.status = 'done')), '[]'))
$$;

create or replace function public.wish_page(wid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare w wishes;
begin
  select * into w from wishes where id = wid and school_id = public.my_school() and not hidden;
  if w.id is null then return null; end if;
  return public.wish_card(w) || jsonb_build_object('me_label', public.wish_official_label(auth.uid()),
    'adopted', exists (select 1 from wish_adoptions where wish_id = wid and user_id = auth.uid()),
    'updates', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'body', u.body, 'status', u.status, 'at', u.created_at,
        'by', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'label', coalesce((select label from wish_adoptions a where a.wish_id = wid and a.user_id = p.id), 'mod'))) order by u.created_at desc)
      from wish_updates u join profiles p on p.id = u.author_id where u.wish_id = wid), '[]'));
end $$;

create or replace function public.wish_post(title_ text, body_ text, cat text, anon_ boolean default true) returns uuid language plpgsql security definer set search_path = public as $$
declare id_ uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from wishes where author_id = auth.uid() and created_at > now() - interval '1 day') >= 3 then raise exception 'three a day is the limit'; end if;
  insert into wishes (title, body, category, anon) values (btrim(title_), nullif(btrim(coalesce(body_, '')), ''), case when cat in ('academics', 'housing', 'food', 'safety', 'clubs', 'getting around', 'money') then cat else 'other' end, coalesce(anon_, true))
  returning id into id_;
  insert into wish_votes (wish_id, user_id) values (id_, auth.uid());
  return id_;
end $$;

create or replace function public.wish_vote(wid uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from wishes where id = wid and school_id = public.my_school() and not hidden) then raise exception 'not found'; end if;
  if on_ then insert into wish_votes (wish_id, user_id) values (wid, auth.uid()) on conflict do nothing; else delete from wish_votes where wish_id = wid and user_id = auth.uid(); end if;
end $$;

-- officials and candidates take a wish on (and can let it go)
create or replace function public.wish_adopt(wid uuid, on_ boolean, note_ text default null) returns void language plpgsql security definer set search_path = public as $$
declare lab text := public.wish_official_label(auth.uid()); w wishes;
begin
  select * into w from wishes where id = wid and school_id = public.my_school() and not hidden;
  if w.id is null then raise exception 'not found'; end if;
  if lab is null then raise exception 'only people campus mods list as officials or candidates can adopt wishes'; end if;
  if on_ then
    insert into wish_adoptions (wish_id, user_id, label, note) values (wid, auth.uid(), lab, nullif(left(btrim(coalesce(note_, '')), 300), '')) on conflict (wish_id, user_id) do update set note = excluded.note;
    update wishes set status = 'adopted' where id = wid and status = 'open';
    -- everyone who upvoted hears about it once
    insert into notifications (user_id, kind, title, link)
    select v.user_id, 'system', (select split_part(full_name, ' ', 1) from profiles where id = auth.uid()) || ' (' || lab || ') took on "' || left(w.title, 60) || '"', '/wish/' || wid
    from wish_votes v where v.wish_id = wid and v.user_id <> auth.uid();
  else
    delete from wish_adoptions where wish_id = wid and user_id = auth.uid();
    update wishes set status = 'open' where id = wid and status = 'adopted' and not exists (select 1 from wish_adoptions where wish_id = wid);
  end if;
end $$;

-- an update on a wish: from someone who adopted it, or a mod (mods can also change the status)
create or replace function public.wish_update(wid uuid, body_ text, status_ text default null) returns void language plpgsql security definer set search_path = public as $$
declare w wishes; is_mod_ boolean := public.is_mod(auth.uid()) or public.is_admin(auth.uid());
begin
  select * into w from wishes where id = wid and school_id = public.my_school();
  if w.id is null then raise exception 'not found'; end if;
  if not (is_mod_ or exists (select 1 from wish_adoptions where wish_id = wid and user_id = auth.uid())) then raise exception 'only whoever adopted it, or a mod'; end if;
  if status_ is not null and status_ not in ('open', 'adopted', 'in progress', 'done', 'not happening') then raise exception 'unknown status'; end if;
  insert into wish_updates (wish_id, author_id, body, status) values (wid, auth.uid(), btrim(body_), status_);
  if status_ is not null then update wishes set status = status_ where id = wid; end if;
  insert into notifications (user_id, kind, title, link)
  select v.user_id, 'system', 'update on "' || left(w.title, 60) || '"' || case when status_ is not null then ': ' || status_ else '' end, '/wish/' || wid
  from wish_votes v where v.wish_id = wid and v.user_id <> auth.uid();
end $$;

-- mods: who can adopt, and taking a wish down
create or replace function public.wish_official_set(u uuid, label_ text, until_ timestamptz default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_mod(auth.uid()) or public.is_admin(auth.uid())) then raise exception 'campus mods only'; end if;
  if not exists (select 1 from profiles where id = u and school_id = public.my_school()) then raise exception 'not at your school'; end if;
  if nullif(btrim(coalesce(label_, '')), '') is null then delete from wish_officials where user_id = u; return; end if;
  insert into wish_officials (user_id, school_id, label, until, granted_by) values (u, public.my_school(), left(btrim(label_), 40), until_, auth.uid())
  on conflict (user_id) do update set label = excluded.label, until = excluded.until, granted_by = excluded.granted_by;
end $$;
create or replace function public.wish_officials_list() returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.is_mod(auth.uid()) or public.is_admin(auth.uid()) then coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'label', o.label, 'until', o.until) order by o.label, p.full_name)
    from wish_officials o join profiles p on p.id = o.user_id where o.school_id = public.my_school()), '[]') else '[]'::jsonb end
$$;
create or replace function public.wish_hide(wid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not ((public.is_mod(auth.uid()) and exists (select 1 from wishes where id = wid and school_id = public.my_school())) or public.is_admin(auth.uid()) or exists (select 1 from wishes where id = wid and author_id = auth.uid())) then raise exception 'not yours'; end if;
  update wishes set hidden = true where id = wid;
end $$;

revoke all on function public.wish_official_label(uuid), public.wish_card(wishes), public.wishes_list(text), public.wish_page(uuid), public.wish_post(text, text, text, boolean), public.wish_vote(uuid, boolean),
  public.wish_adopt(uuid, boolean, text), public.wish_update(uuid, text, text), public.wish_official_set(uuid, text, timestamptz), public.wish_officials_list(), public.wish_hide(uuid) from anon, public;
grant execute on function public.wishes_list(text), public.wish_page(uuid), public.wish_post(text, text, text, boolean), public.wish_vote(uuid, boolean),
  public.wish_adopt(uuid, boolean, text), public.wish_update(uuid, text, text), public.wish_official_set(uuid, text, timestamptz), public.wish_officials_list(), public.wish_hide(uuid) to authenticated;
