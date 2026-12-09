-- 1. Short club links: rallyu.app/<school>/<handle> (rallyu.app/rpi/ski). Every club gets a handle made from its
--    page address when it's created, so a new club's handle is seen by mods with the rest of the club when they
--    verify it: nothing extra to review. After that, officers change it themselves, with guards instead of a mod:
--    the format, reserved words, the word check used everywhere, and once a semester (120 days).
--    An old handle keeps sending people to the club for 60 days, then anyone can take it.
-- 2. Invite links for clubs: a link that drops someone straight into the club, made by an officer, with an end date
--    and a most-uses if they want, and turned off any time. For private clubs, teams, chapters.

alter table public.orgs add column if not exists handle text, add column if not exists handle_changed_at timestamptz;

create or replace function public.handle_norm(h text) returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(regexp_replace(lower(coalesce(h, '')), '[\s_.]+', '-', 'g'), '[^a-z0-9-]+', '', 'g'))
$$;
create or replace function public.handle_reserved(h text) returns boolean language sql immutable as $$
  select h = any (array['admin','admins','mod','mods','moderator','official','staff','team','rally','rallyu','support','help','about','join','login','signin','sign-in','signup',
    'settings','events','event','e','o','v','g','i','u','org','orgs','club','clubs','school','schools','campus','app','api','www','home','new','edit','terms','privacy',
    'union','student-union','president','dean','police','security','null','undefined','test','everyone','all'])
$$;

-- everyone gets one now: the page address, cut to 30 (made unique within the school)
do $$
declare r record; base text; h text; n int;
begin
  for r in select id, school_id, slug from public.orgs where handle is null order by created_at loop
    base := left(public.handle_norm(r.slug), 30); if char_length(base) < 2 then base := 'club'; end if;
    h := base; n := 1;
    while exists (select 1 from public.orgs where school_id = r.school_id and handle = h) or public.handle_reserved(h) loop
      n := n + 1; h := left(base, 27) || '-' || n;
    end loop;
    update public.orgs set handle = h where id = r.id;
  end loop;
end $$;
create unique index if not exists orgs_school_handle on public.orgs (school_id, handle) where handle is not null;

create table if not exists public.org_handles_old (
  school_id uuid not null references public.schools (id) on delete cascade,
  handle text not null, org_id uuid not null references public.orgs (id) on delete cascade,
  retired_at timestamptz not null default now(), released_at timestamptz not null
);
create index if not exists org_handles_old_lookup on public.org_handles_old (school_id, handle, released_at);
alter table public.org_handles_old enable row level security;

-- a new club's handle: its page address
create or replace function public.org_handle_default() returns trigger language plpgsql as $$
declare base text; h text; n int := 1;
begin
  if new.handle is not null then return new; end if;
  base := left(public.handle_norm(new.slug), 30); if char_length(base) < 2 then base := 'club'; end if;
  h := base;
  while exists (select 1 from public.orgs where school_id = new.school_id and handle = h)
     or exists (select 1 from public.org_handles_old where school_id = new.school_id and handle = h and released_at > now())
     or public.handle_reserved(h) loop
    n := n + 1; h := left(base, 27) || '-' || n;
  end loop;
  new.handle := h; return new;
end $$;
drop trigger if exists org_handle_default on public.orgs;
create trigger org_handle_default before insert on public.orgs for each row execute function public.org_handle_default();

create or replace function public.set_org_handle(o uuid, h text) returns text
language plpgsql security definer set search_path = public as $$
declare og record; x text := public.handle_norm(h);
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  select * into og from orgs where id = o;
  if x = og.handle then return x; end if;
  if x !~ '^[a-z0-9][a-z0-9-]{1,29}$' then raise exception 'use 2 to 30 letters, numbers or dashes'; end if;
  if public.handle_reserved(x) then raise exception 'that one is saved for rally · try another'; end if;
  if public.text_flag(replace(x, '-', ' '), true) is not null then raise exception 'pick a different one'; end if;
  if exists (select 1 from orgs where school_id = og.school_id and handle = x and id <> o)
     or exists (select 1 from org_handles_old where school_id = og.school_id and handle = x and released_at > now() and org_id <> o) then
    raise exception 'another club has that one'; end if;
  -- live clubs: once a semester (a club still waiting on verification can change it freely)
  if og.status = 'active' and og.handle_changed_at > now() - interval '120 days' then
    raise exception 'you can change it again on %', to_char(og.handle_changed_at + interval '120 days', 'Mon DD');
  end if;
  insert into org_handles_old (school_id, handle, org_id, released_at) values (og.school_id, og.handle, o, now() + interval '60 days');
  delete from org_handles_old where school_id = og.school_id and handle = x and org_id = o;   -- taking back its own old one
  update orgs set handle = x, handle_changed_at = case when og.status = 'active' then now() else handle_changed_at end where id = o;
  return x;
end $$;

/** rallyu.app/<school>/<handle> → the club's page (an old handle still works for 60 days). */
create or replace function public.resolve_handle(short text, h text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('school', lower(s.short_name), 'slug', og.slug, 'id', og.id, 'handle', og.handle)
    from schools s join orgs og on og.school_id = s.id
   where lower(s.short_name) = lower(short) and og.status = 'active'
     and (og.handle = public.handle_norm(h)
          or og.id = (select org_id from org_handles_old x where x.school_id = s.id and x.handle = public.handle_norm(h) and x.released_at > now() order by retired_at desc limit 1))
   order by (og.handle = public.handle_norm(h)) desc limit 1
$$;

/** An org's short link pieces, for sharing from the app. */
create or replace function public.org_link(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('school', lower(s.short_name), 'handle', og.handle, 'slug', og.slug, 'changed_at', og.handle_changed_at, 'status', og.status)
    from orgs og join schools s on s.id = og.school_id where og.id = o
$$;

-- ---------- invite links ----------
create table if not exists public.org_invites (
  code text primary key, org_id uuid not null references public.orgs (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null, created_at timestamptz not null default now(),
  expires_at timestamptz, max_uses int check (max_uses is null or max_uses between 1 and 1000), uses int not null default 0, revoked_at timestamptz
);
create index if not exists org_invites_org on public.org_invites (org_id);
alter table public.org_invites enable row level security;

create or replace function public.create_org_invite(o uuid, days int default 7, max int default null) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if (select count(*) from org_invites where org_id = o and revoked_at is null and (expires_at is null or expires_at > now())) >= 10 then raise exception 'up to 10 links at a time · turn one off first'; end if;
  loop
    c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    exit when not exists (select 1 from org_invites where code = c);
  end loop;
  insert into org_invites (code, org_id, created_by, expires_at, max_uses) values (c, o, auth.uid(), case when days is null then null else now() + make_interval(days => least(days, 365)) end, max);
  return c;
end $$;

create or replace function public.org_invites_list(o uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'expires_at', expires_at, 'max_uses', max_uses, 'uses', uses, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
            from org_invites where org_id = o and revoked_at is null and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses));
end $$;

create or replace function public.revoke_org_invite(c text) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from org_invites where code = c;
  if o is null or not public.is_org_officer(o) then raise exception 'officers only'; end if;
  update org_invites set revoked_at = now() where code = c;
end $$;

/** What an invite link shows before you join (anyone can see it, signed in or not). */
create or replace function public.org_invite_info(c text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('org', jsonb_build_object('id', og.id, 'name', og.name, 'logo_path', og.logo_path, 'color', og.color, 'tagline', og.tagline),
           'school', s.name, 'school_id', s.id, 'members', (select count(*) from org_members m where m.org_id = og.id and m.status = 'active'),
           'ok', i.revoked_at is null and (i.expires_at is null or i.expires_at > now()) and (i.max_uses is null or i.uses < i.max_uses),
           'mine', exists (select 1 from org_members m where m.org_id = og.id and m.user_id = auth.uid() and m.status = 'active'))
    from org_invites i join orgs og on og.id = i.org_id join schools s on s.id = og.school_id
   where i.code = lower(c)
$$;

create or replace function public.accept_org_invite(c text) returns uuid
language plpgsql security definer set search_path = public as $$
declare i record; og record; me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into i from org_invites where code = lower(c) for update;
  if i.code is null or i.revoked_at is not null or (i.expires_at is not null and i.expires_at <= now()) or (i.max_uses is not null and i.uses >= i.max_uses) then
    raise exception 'this invite link has ended · ask the club for a new one'; end if;
  select * into og from orgs where id = i.org_id;
  if og.school_id is distinct from public.my_school() then raise exception 'this club is at another school'; end if;
  if exists (select 1 from org_members where org_id = og.id and user_id = me and status = 'active') then return og.id; end if;
  insert into org_members (org_id, user_id, role, status) values (og.id, me, 'member', 'active')
  on conflict (org_id, user_id) do update set status = 'active';
  update org_invites set uses = uses + 1 where code = i.code;
  return og.id;
end $$;

revoke all on function public.set_org_handle(uuid, text), public.create_org_invite(uuid, int, int), public.org_invites_list(uuid), public.revoke_org_invite(text), public.accept_org_invite(text) from public, anon;
grant execute on function public.set_org_handle(uuid, text), public.create_org_invite(uuid, int, int), public.org_invites_list(uuid), public.revoke_org_invite(text), public.accept_org_invite(text), public.org_link(uuid) to authenticated;
grant execute on function public.resolve_handle(text, text), public.org_invite_info(text) to anon, authenticated;
