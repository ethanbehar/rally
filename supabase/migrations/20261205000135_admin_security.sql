-- Two security steps for rally's team.
--
-- 1. Two-step sign-in. Admin and moderator powers now only work when the session has passed a second check (an
--    authenticator app code, Supabase's "aal2"). Signed in with just the email code, an admin is an ordinary user
--    until they enter their app code; the app walks them through setting it up the first time. Checks about
--    someone else ("is this person an admin?") are unchanged.
-- 2. A log of what the team does: every change an admin or moderator makes to someone else's things (suspending,
--    removing, approving, editing) is written down with who, what and when, for the admin page's "log".

create or replace function public.strong_session() returns boolean
language sql stable set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

create or replace function public.is_admin(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = uid)
     and (uid is distinct from auth.uid() or public.strong_session())
$$;

create or replace function public.is_mod(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin(uid) or (
    exists (select 1 from public.mods m join public.profiles p on p.id = m.user_id where m.user_id = uid and m.school_id = p.school_id)
    and (uid is distinct from auth.uid() or public.strong_session()))
$$;

-- what the app shows: 'admin' / 'mod' when the powers are on, 'admin_2fa' / 'mod_2fa' when the person is on the
-- team but hasn't done the second step in this session yet
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.admins where user_id = auth.uid()) then case when public.strong_session() then 'admin' else 'admin_2fa' end
    when exists (select 1 from public.mods m join public.profiles p on p.id = m.user_id where m.user_id = auth.uid() and m.school_id = p.school_id)
      then case when public.strong_session() then 'mod' else 'mod_2fa' end
  end
$$;

-- ---------- the log ----------
create table if not exists public.admin_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid references public.profiles (id) on delete set null,
  role       text not null,
  tbl        text not null,
  op         text not null,
  row_id     text,
  who_id     uuid,                   -- whose thing it was, when we can tell
  changed    text[],
  summary    text,
  at         timestamptz not null default now()
);
create index if not exists admin_log_at on public.admin_log (at desc);
alter table public.admin_log enable row level security;   -- read through admin_log_list only

create or replace function public.audit_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r text; o jsonb; n jsonb; owner uuid; k text; ch text[] := '{}'; col text;
begin
  if me is null then return coalesce(new, old); end if;
  r := case when exists (select 1 from admins where user_id = me) then 'admin'
            when exists (select 1 from mods where user_id = me) then 'mod' end;
  if r is null then return coalesce(new, old); end if;
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  -- whose thing it is: their own things are just them using rally, not team actions
  foreach col in array array['user_id', 'author_id', 'created_by', 'poster_id', 'sender_id', 'host_user_id', 'provider_id', 'requester_id'] loop
    owner := coalesce((n ->> col), (o ->> col))::uuid;
    exit when owner is not null;
  end loop;
  if tg_table_name = 'profiles' then owner := coalesce((n ->> 'id'), (o ->> 'id'))::uuid; end if;
  if owner = me then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    for k in select key from jsonb_each(n) loop
      if k not in ('updated_at', 'last_seen_at', 'last_read_at') and (o -> k) is distinct from (n -> k) then ch := ch || k; end if;
    end loop;
    if cardinality(ch) = 0 then return new; end if;
  end if;
  insert into admin_log (actor_id, role, tbl, op, row_id, who_id, changed, summary)
  values (me, r, tg_table_name, lower(tg_op), coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id'), owner, nullif(ch, '{}'),
          left(coalesce(n ->> 'title', o ->> 'title', n ->> 'name', o ->> 'name', n ->> 'full_name', o ->> 'full_name', n ->> 'body', o ->> 'body', n ->> 'email', o ->> 'email'), 80));
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'orgs', 'org_members', 'posts', 'events', 'comments', 'messages', 'tasks', 'reports', 'mods', 'admins',
                           'potw_entries', 'drop_prompts', 'schools', 'deals', 'quests', 'places', 'news_requests', 'incoming_requests', 'verifications', 'listings', 'services']
  loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists audit_team on public.%I', t);
    execute format('create trigger audit_team after insert or update or delete on public.%I for each row execute function public.audit_team()', t);
  end loop;
end $$;

-- the log for the admin page: newest first, with names
create or replace function public.admin_log_list(lim int default 100, before_id bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'role', l.role, 'tbl', l.tbl, 'op', l.op, 'row_id', l.row_id, 'changed', l.changed, 'summary', l.summary,
                                        'actor', a.full_name, 'who', w.full_name, 'who_id', l.who_id) order by l.id desc)
      from (select * from admin_log where before_id is null or id < before_id order by id desc limit least(lim, 300)) l
      left join profiles a on a.id = l.actor_id left join profiles w on w.id = l.who_id), '[]'::jsonb) end
$$;
revoke all on function public.admin_log_list(int, bigint), public.audit_team() from public, anon;
grant execute on function public.admin_log_list(int, bigint) to authenticated;
