-- A short note people choose to drop ("at folsom", "free for food"), gone after a few hours, and a dot for friends who are
-- here right now. Nobody is ever told when somebody was last on, and if you hide your dot you don't see anyone else's.
create table if not exists public.people_notes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 40),
  until timestamptz not null
);
create table if not exists public.people_here (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.people_notes enable row level security;
alter table public.people_here enable row level security;
revoke all on public.people_notes, public.people_here from anon, authenticated;

create or replace function public.online_hidden(u uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select privacy ->> 'hide_online' from profiles where id = u), 'false') = 'true' $$;

create or replace function public.here_ping() returns void language sql security definer set search_path to 'public' as $$
  insert into people_here (user_id) select auth.uid() where auth.uid() is not null and exists (select 1 from profiles where id = auth.uid() and deleted_at is null) and not public.online_hidden(auth.uid())
  on conflict (user_id) do update set at = now() $$;

create or replace function public.note_set(body_ text, hours int default 4) returns void language plpgsql security definer set search_path to 'public' as $$
declare t text := nullif(btrim(coalesce(body_, '')), ''); why text;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if t is null then delete from people_notes where user_id = auth.uid(); return; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  why := public.text_flag(t, true);
  if why is not null then raise exception 'that one isn''t allowed on rally'; end if;
  insert into people_notes (user_id, body, until) values (auth.uid(), left(t, 40), now() + make_interval(hours => least(greatest(coalesce(hours, 4), 1), 12)))
  on conflict (user_id) do update set body = excluded.body, until = excluded.until;
end $$;

-- notes: yours, your friends', and people in an org with you. the dot: friends only, and only if neither of you hides it
create or replace function public.people_now(ids uuid[]) returns jsonb language sql stable security definer set search_path to 'public' as $$
  with me as (select auth.uid() as id, public.online_hidden(auth.uid()) as hid),
       who as (select distinct x as id from unnest(ids[1:300]) x, me where me.id is not null and x is not null and not public.is_blocked_between(me.id, x)),
       rel as (select w.id, w.id = me.id as mine, public.are_friends(me.id, w.id) as pal,
                      exists (select 1 from org_members a join org_members b on b.org_id = a.org_id where a.user_id = me.id and b.user_id = w.id and a.status = 'active' and b.status = 'active') as mate from who w, me)
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'note', n.body, 'on', o.on_)) filter (where n.body is not null or o.on_), '[]'::jsonb)
    from rel r cross join me
    left join people_notes n on n.user_id = r.id and n.until > now() and (r.mine or r.pal or r.mate)
    left join lateral (select (r.pal and not me.hid and not public.online_hidden(r.id) and exists (select 1 from people_here h where h.user_id = r.id and h.at > now() - interval '4 minutes')) as on_) o on true $$;

-- hiding it clears it at once
create or replace function public.online_forget() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin if new.privacy ->> 'hide_online' = 'true' then delete from people_here where user_id = new.id; end if; return new; end $$;
drop trigger if exists online_forget on public.profiles;
create trigger online_forget after update of privacy on public.profiles for each row execute function public.online_forget();

revoke execute on function public.online_hidden(uuid), public.online_forget() from public, anon, authenticated;
revoke execute on function public.here_ping(), public.note_set(text, int), public.people_now(uuid[]) from public, anon;
grant execute on function public.here_ping(), public.note_set(text, int), public.people_now(uuid[]) to authenticated;
