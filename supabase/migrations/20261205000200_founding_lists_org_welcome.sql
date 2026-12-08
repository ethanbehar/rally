-- 1. Founding members: when and how each person got the badge (automatically as one of the first to join, or given by
--    the team, and by whom), a list anyone at the school can open from the badge, and a fuller one for the team.
--    Also closes a gap: the founding badge could be set on your own profile with a direct update. Now only the
--    automatic path and the team can change it.
-- 2. A welcome when someone joins an org: a quiet "Maya Rao joined" line in #general (it doesn't mark the channel
--    unread or notify anyone; several joins close together share one line), and an optional note from the officers
--    shown once to each new member.

-- ---------- founding members ----------
alter table public.profiles add column if not exists founding_at timestamptz;
alter table public.profiles add column if not exists founding_how text check (founding_how in ('auto', 'hand'));
alter table public.profiles add column if not exists founding_by uuid references public.profiles(id) on delete set null;

-- runs after profiles_founding_first (alphabetical order of before-triggers), which sets the automatic badge
create or replace function public.founding_record() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.founding and (tg_op = 'INSERT' or not old.founding) then
    new.founding_at := now();
    if current_setting('rally.founding_auto', true) = new.id::text or auth.uid() is null or auth.uid() = new.id then
      new.founding_how := 'auto'; new.founding_by := null;
    else
      new.founding_how := 'hand'; new.founding_by := auth.uid();
    end if;
  elsif not new.founding and tg_op = 'UPDATE' and old.founding then
    new.founding_at := null; new.founding_how := null; new.founding_by := null;
  end if;
  return new;
end $$;
drop trigger if exists profiles_founding_record on public.profiles;
create trigger profiles_founding_record before insert or update on public.profiles for each row execute function public.founding_record();

/** Whether the signed-in person is on Rally's team (no two-step check: for guards, not for team tools). */
create or replace function public.on_rally_team() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

-- the guard on columns people can't change about themselves now covers the badge and when they joined
create or replace function public.protect_profile_columns() returns trigger
language plpgsql as $$
begin
  if current_setting('rally.bypass', true) = 'on' then return new; end if;
  if new.id <> old.id or new.school_id <> old.school_id or new.school_email <> old.school_email
     or new.verified <> old.verified or new.verified_at is distinct from old.verified_at
     or new.role <> old.role or new.full_name <> old.full_name
     or new.name_changed_at is distinct from old.name_changed_at
     or new.suspended_at is distinct from old.suspended_at
     or new.created_at <> old.created_at then
    if auth.uid() is not null and auth.role() = 'authenticated' then
      raise exception 'use the dedicated action to change that field';
    end if;
  end if;
  if (new.founding <> old.founding or new.founding_how is distinct from old.founding_how or new.founding_by is distinct from old.founding_by)
     and auth.uid() is not null and auth.role() = 'authenticated'
     and coalesce(current_setting('rally.founding_auto', true), '') <> new.id::text
     and not public.on_rally_team() then
    raise exception 'the founding badge is given by the rally team';
  end if;
  return new;
end $$;

-- what's known about the people who already have it: the date they joined, given automatically
update public.profiles set founding_at = created_at, founding_how = 'auto' where founding and founding_at is null;

/** The founding members at my school, in the order they got it, numbered. Anyone signed in can see this. */
create or replace function public.founding_members() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'school', (select coalesce(short_name, name) from schools where id = public.my_school()),
    'cap', (select founding_cap from schools where id = public.my_school()),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name, 'avatar_path', x.avatar_path, 'n', x.n, 'me', x.id = auth.uid()) order by x.n)
      from (select p.id, p.full_name, p.avatar_path, p.deleted_at, p.suspended_at, row_number() over (order by coalesce(p.founding_at, p.created_at), p.created_at, p.id)::int as n
              from profiles p where p.school_id = public.my_school() and p.founding) x
     where x.deleted_at is null and x.suspended_at is null and not public.is_blocked_between(auth.uid(), x.id)), '[]'::jsonb))
$$;

/** For the team: everyone with the badge at a school (mine if none given), how and when they got it, and by whom. */
create or replace function public.founding_admin_list(s uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  s := coalesce(s, public.my_school());
  return jsonb_build_object(
    'school', (select coalesce(short_name, name) from schools where id = s),
    'cap', (select founding_cap from schools where id = s), 'auto', (select founding_auto from schools where id = s),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'at', coalesce(p.founding_at, p.created_at),
        'how', coalesce(p.founding_how, 'auto'), 'by', (select full_name from profiles b where b.id = p.founding_by), 'gone', p.deleted_at is not null or p.suspended_at is not null)
        order by coalesce(p.founding_at, p.created_at), p.created_at) from profiles p where p.school_id = s and p.founding), '[]'::jsonb));
end $$;

revoke execute on function public.founding_record() from anon, public, authenticated;
revoke execute on function public.founding_members(), public.founding_admin_list(uuid) from anon, public;
grant execute on function public.founding_members(), public.founding_admin_list(uuid) to authenticated;

-- ---------- a welcome when someone joins an org ----------
alter table public.orgs add column if not exists welcome_note text check (char_length(welcome_note) <= 500);
alter table public.orgs add column if not exists welcome_note_by uuid references public.profiles(id) on delete set null;
alter table public.orgs add column if not exists welcome_note_at timestamptz;
alter table public.org_members add column if not exists welcome_seen_at timestamptz;
create table if not exists public.org_left (
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(), primary key (org_id, user_id));
alter table public.org_left enable row level security;

create or replace function public.org_member_left_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'active' then
    insert into org_left (org_id, user_id, at) values (old.org_id, old.user_id, now()) on conflict (org_id, user_id) do update set at = now();
  end if;
  return old;
exception when foreign_key_violation then return old;   -- the org or the person is being deleted
end $$;
drop trigger if exists org_member_left_note on public.org_members;
create trigger org_member_left_note after delete on public.org_members for each row execute function public.org_member_left_note();

/** "Maya Rao joined" in the org's #general. Joins within ten minutes of each other share one line. */
create or replace function public.org_member_joined() returns trigger
language plpgsql security definer set search_path = public as $$
declare g uuid; nm text; m public.messages; names jsonb; n int; line text;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then return new; end if;
  if auth.uid() is null or new.role = 'owner' then return new; end if;   -- sample data, scheduled jobs; whoever made the org
  if exists (select 1 from org_left where org_id = new.org_id and user_id = new.user_id and at > now() - interval '1 day') then return new; end if;
  select id into g from threads where org_id = new.org_id and kind = 'org_channel' and name = 'general' and not officers_only order by created_at limit 1;
  if g is null then return new; end if;
  select full_name into nm from profiles where id = new.user_id;
  if coalesce(nm, '') = '' then return new; end if;
  select * into m from messages where thread_id = g and kind = 'system' and meta ->> 'type' = 'joined' and created_at > now() - interval '10 minutes' and deleted_at is null order by created_at desc limit 1;
  names := coalesce(m.meta -> 'names', '[]'::jsonb) || to_jsonb(nm);
  n := jsonb_array_length(names);
  line := case when n = 1 then nm || ' joined'
               when n = 2 then (names ->> 0) || ' and ' || (names ->> 1) || ' joined'
               else (names ->> 0) || ', ' || (names ->> 1) || ' and ' || (n - 2) || ' other' || case when n = 3 then '' else 's' end || ' joined' end;
  if m.id is null then
    insert into messages (thread_id, sender_id, kind, body, meta) values (g, null, 'system', line, jsonb_build_object('type', 'joined', 'names', names));
  else
    update messages set body = line, meta = jsonb_build_object('type', 'joined', 'names', names) where id = m.id;
  end if;
  return new;
end $$;
drop trigger if exists org_member_joined on public.org_members;
create trigger org_member_joined after insert or update of status on public.org_members for each row execute function public.org_member_joined();

-- a "joined" line is on the channel for anyone who looks, but doesn't mark it unread for everyone
create or replace function public.touch_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'system' and new.meta ->> 'type' = 'joined' then return new; end if;
  update public.threads set last_message_at = new.created_at where id = new.thread_id;
  return new;
end $$;

/** Officers write (or clear, with an empty note) the welcome a new member sees once. */
create or replace function public.org_welcome_set(o uuid, note text) returns void
language plpgsql security definer set search_path = public as $$
declare t text := nullif(btrim(coalesce(note, '')), ''); r text;
begin
  if not public.is_org_officer(o) then raise exception 'only officers can write the welcome'; end if;
  if t is not null then
    if char_length(t) > 500 then raise exception 'keep it under 500 characters'; end if;
    r := public.automod_check('post', t);
    if r like 'block:%' then raise exception '%', substr(r, 8); end if;
  end if;
  update orgs set welcome_note = t, welcome_note_by = case when t is null then null else auth.uid() end,
         welcome_note_at = case when t is null then null else coalesce(welcome_note_at, now()) end
   where id = o;
end $$;

/** The welcome for me in this org, if I joined after it was written and haven't seen it. */
create or replace function public.org_welcome_get(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('note', g.welcome_note, 'org', g.name, 'by', (select full_name from profiles where id = g.welcome_note_by), 'by_id', g.welcome_note_by)
    from orgs g join org_members m on m.org_id = g.id and m.user_id = auth.uid() and m.status = 'active'
   where g.id = o and g.welcome_note is not null and m.welcome_seen_at is null and m.joined_at >= g.welcome_note_at - interval '1 minute'
     and g.welcome_note_by is distinct from auth.uid()
$$;
/** For officers editing it. */
create or replace function public.org_welcome_note(o uuid) returns text
language sql stable security definer set search_path = public as $$
  select welcome_note from orgs where id = o and public.is_org_officer(o)
$$;
create or replace function public.org_welcome_seen(o uuid) returns void
language sql security definer set search_path = public as $$
  update org_members set welcome_seen_at = now() where org_id = o and user_id = auth.uid()
$$;

revoke execute on function public.org_member_left_note(), public.org_member_joined() from anon, public, authenticated;
revoke execute on function public.org_welcome_set(uuid, text), public.org_welcome_get(uuid), public.org_welcome_note(uuid), public.org_welcome_seen(uuid) from anon, public;
grant execute on function public.org_welcome_set(uuid, text), public.org_welcome_get(uuid), public.org_welcome_note(uuid), public.org_welcome_seen(uuid) to authenticated;
