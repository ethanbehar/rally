-- Student moderators for a space's chat (a class year, a hall): picked by rally's team from the people who are
-- actually active there. A space moderator can take a message down in that chat, and is told when they're picked.
create table if not exists public.space_mods (
  thread_id  uuid not null references public.threads (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  added_by   uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
alter table public.space_mods enable row level security;

create or replace function public.is_space_mod(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from space_mods where thread_id = t and user_id = auth.uid())
$$;

/** Who moderates this chat (anyone in it can see), and for rally's team, who'd be good at it: the people who've
 *  said the most here in the last 30 days. */
create or replace function public.space_mods_list(t uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare team boolean := public.is_mod();
begin
  if not team and not exists (select 1 from thread_members where thread_id = t and user_id = auth.uid()) then return jsonb_build_object('mods', '[]'::jsonb, 'candidates', '[]'::jsonb); end if;
  return jsonb_build_object(
    'mods', (select coalesce(jsonb_agg(jsonb_build_object('user_id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) order by s.created_at), '[]'::jsonb)
             from space_mods s join profiles p on p.id = s.user_id where s.thread_id = t),
    'candidates', case when team then (select coalesce(jsonb_agg(x order by (x ->> 'messages')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('user_id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'messages', count(*)) x
        from messages m join profiles p on p.id = m.sender_id
        where m.thread_id = t and m.deleted_at is null and m.kind <> 'system' and m.created_at > now() - interval '30 days'
          and not exists (select 1 from space_mods s where s.thread_id = t and s.user_id = p.id)
        group by p.id order by count(*) desc limit 8) c) else '[]'::jsonb end);
end $$;

create or replace function public.space_mod_set(t uuid, u uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare th threads; nm text;
begin
  select * into th from threads where id = t;
  if th.id is null or not public.is_mod() or th.school_id is distinct from public.my_school() then raise exception 'team only'; end if;
  if th.org_id is not null then raise exception 'orgs have officers for this'; end if;
  if on_ then
    insert into space_mods (thread_id, user_id, added_by) values (t, u, auth.uid()) on conflict do nothing;
    nm := coalesce(th.name, 'your space');
    perform public.notify(u, 'org_approved', 'you''re now a moderator of ' || nm, '/chat/' || t, 'you can take down messages that break the rules. hold a message and choose remove');
  else
    delete from space_mods where thread_id = t and user_id = u;
  end if;
end $$;

-- space moderators can take a message down in their chat (officers and rally's team as before)
create or replace function public.remove_message(m uuid) returns void
language plpgsql security definer set search_path = public as $$
declare msg messages; th threads;
begin
  select * into msg from messages where id = m and deleted_at is null;
  if msg.id is null then raise exception 'that message is already gone'; end if;
  select * into th from threads where id = msg.thread_id;
  if not (public.is_mod() or (th.org_id is not null and public.is_org_officer(th.org_id)) or public.is_space_mod(th.id)) then raise exception 'only a moderator of this chat can remove a message here'; end if;
  if msg.kind = 'system' then raise exception 'that one can''t be removed'; end if;
  update messages set deleted_at = now(), body = null, image_path = null, meta = '{}'::jsonb where id = m;
  delete from message_reactions where message_id = m;
  insert into messages (thread_id, sender_id, kind, body) values (msg.thread_id, null, 'system', case when th.org_id is not null then 'an officer removed a message' else 'a moderator removed a message' end);
end $$;

revoke execute on function public.is_space_mod(uuid), public.space_mods_list(uuid), public.space_mod_set(uuid, uuid, boolean) from anon, public;
grant execute on function public.is_space_mod(uuid), public.space_mods_list(uuid), public.space_mod_set(uuid, uuid, boolean) to authenticated;
