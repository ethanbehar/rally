-- 1. each school's own map: how far in it opens, and named areas (a second campus, a part of a big one) to jump between
-- 2. no two orgs with the same name at one school, and a list of look-alikes to ask about while making one
-- 3. a way out when an owner won't (or can't) hand a club over: officers ask, rally's team reassigns
-- 4. officers can take a message down in their own org's channels

-- ---------- 1. map ----------
alter table public.schools add column if not exists map_span numeric check (map_span between 0.002 and 0.5);
alter table public.schools add column if not exists areas jsonb not null default '[]'::jsonb;

create or replace function public.admin_school_map(s uuid, span_ numeric, areas_ jsonb, lat_ double precision default null, lng_ double precision default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if jsonb_typeof(areas_) <> 'array' or jsonb_array_length(areas_) > 12 then raise exception 'up to twelve areas'; end if;
  update schools set map_span = span_, areas = areas_, lat = coalesce(lat_, lat), lng = coalesce(lng_, lng) where id = s;
end $$;
revoke execute on function public.admin_school_map(uuid, numeric, jsonb, double precision, double precision) from anon, public;
grant execute on function public.admin_school_map(uuid, numeric, jsonb, double precision, double precision) to authenticated;

-- ---------- 2. names ----------
/** Orgs already running at my school that look like this name (the union's unclaimed listings have their own list). */
create or replace function public.existing_matches(q text) returns table (id uuid, name text, tagline text, score numeric)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.tagline, round(public.club_name_score(q, o.name), 2)
    from public.orgs o
   where o.school_id = public.my_school() and not coalesce(o.unclaimed, false) and o.status in ('active', 'pending') and length(trim(coalesce(q, ''))) >= 3
     and public.club_name_score(q, o.name) >= 0.6
   order by 4 desc, o.name limit 3
$$;
revoke execute on function public.existing_matches(text) from anon, public;
grant execute on function public.existing_matches(text) to authenticated;

create or replace function public.orgs_no_twin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' and lower(btrim(new.name)) = lower(btrim(old.name)) then return new; end if;
  if exists (select 1 from orgs o where o.school_id = new.school_id and o.id <> new.id and lower(btrim(o.name)) = lower(btrim(new.name))
             and not coalesce(o.unclaimed, false) and o.status <> 'suspended') then
    raise exception 'there''s already an org called % here. join that one, or pick a different name', btrim(new.name);
  end if;
  return new;
end $$;
drop trigger if exists orgs_no_twin on public.orgs;
create trigger orgs_no_twin before insert or update of name on public.orgs for each row execute function public.orgs_no_twin();

-- ---------- 3. an owner who won't hand over ----------
create table if not exists public.org_owner_requests (
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  why        text check (char_length(why) <= 300),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
alter table public.org_owner_requests enable row level security;

/** An officer asks rally's team for a new owner. Once more than half of the officers have asked (or the only officer
 *  has, when the owner hasn't opened rally in 60 days), the team is told. Returns how many have asked and how many it takes. */
create or replace function public.org_owner_request(o uuid, why_ text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); officers int; asked int; need int; og orgs; quiet boolean;
begin
  if not exists (select 1 from org_members where org_id = o and user_id = me and status = 'active' and role = 'officer') then
    raise exception 'only an officer can ask for this';
  end if;
  select * into og from orgs where id = o;
  insert into org_owner_requests (org_id, user_id, why) values (o, me, nullif(left(btrim(coalesce(why_, '')), 300), ''))
    on conflict (org_id, user_id) do update set why = excluded.why, created_at = now();
  select count(*) into officers from org_members where org_id = o and status = 'active' and role = 'officer';
  select count(*) into asked from org_owner_requests r join org_members m on m.org_id = r.org_id and m.user_id = r.user_id and m.role = 'officer' and m.status = 'active' where r.org_id = o;
  quiet := not exists (select 1 from analytics_events e join org_members m on m.user_id = e.user_id where m.org_id = o and m.role = 'owner' and e.at > now() - interval '60 days');
  need := case when quiet then 1 else floor(officers / 2.0)::int + 1 end;
  if asked >= need and not exists (select 1 from admin_alerts where kind = 'owner' and body like '%' || o::text || '%' and cleared_at is null) then
    insert into admin_alerts (kind, school_id, title, body)
    values ('owner', og.school_id, 'officers of ' || og.name || ' asked for a new owner',
      asked || ' of ' || officers || ' officers' || case when quiet then ' · the owner hasn''t opened rally in 60 days' else '' end || ' · /org/manage/' || o::text);
  end if;
  return jsonb_build_object('asked', asked, 'need', need, 'officers', officers);
end $$;

/** Rally's team makes someone else the owner. The old owner stays on as an officer; both are told; it's logged. */
create or replace function public.org_reassign_owner(o uuid, to_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare og orgs; old uuid;
begin
  select * into og from orgs where id = o;
  if og.id is null or not public.is_mod() or og.school_id <> public.my_school() then raise exception 'team only'; end if;
  if not exists (select 1 from org_members where org_id = o and user_id = to_user and status = 'active') then raise exception 'they need to be a member first'; end if;
  perform set_config('rally.bypass', 'on', true);
  for old in select user_id from org_members where org_id = o and role = 'owner' and user_id <> to_user loop
    update org_members set role = 'officer' where org_id = o and user_id = old;
    perform public.notify(old, 'org_approved', 'rally''s team changed who runs ' || og.name, '/org/' || o, 'you''re still an officer. reply to hello@rallyu.app if this is a mistake');
  end loop;
  update org_members set role = 'owner' where org_id = o and user_id = to_user;
  perform public.notify(to_user, 'org_approved', 'you now run ' || og.name, '/organize/' || o, null);
  delete from org_owner_requests where org_id = o;
  update admin_alerts set cleared_at = now() where kind = 'owner' and body like '%' || o::text || '%' and cleared_at is null;
  begin
    insert into admin_log (actor_id, role, tbl, op, row_id, who_id, summary)
    values (auth.uid(), case when public.is_admin() then 'admin' else 'mod' end, 'orgs', 'owner', o::text, to_user, 'made them the owner of ' || og.name);
  exception when others then null;   -- the log is nice to have, the change is the point
  end;
end $$;
revoke execute on function public.org_owner_request(uuid, text), public.org_reassign_owner(uuid, uuid) from anon, public;
grant execute on function public.org_owner_request(uuid, text), public.org_reassign_owner(uuid, uuid) to authenticated;

-- ---------- 4. officers take a message down ----------
create or replace function public.remove_message(m uuid) returns void
language plpgsql security definer set search_path = public as $$
declare msg messages; th threads;
begin
  select * into msg from messages where id = m and deleted_at is null;
  if msg.id is null then raise exception 'that message is already gone'; end if;
  select * into th from threads where id = msg.thread_id;
  if not (public.is_mod() or (th.org_id is not null and public.is_org_officer(th.org_id))) then raise exception 'only an officer of this org can remove a message here'; end if;
  if msg.kind = 'system' then raise exception 'that one can''t be removed'; end if;
  update messages set deleted_at = now(), body = null, image_path = null, meta = '{}'::jsonb where id = m;
  delete from message_reactions where message_id = m;
  insert into messages (thread_id, sender_id, kind, body) values (msg.thread_id, null, 'system', 'an officer removed a message');
end $$;
revoke execute on function public.remove_message(uuid) from anon, public;
grant execute on function public.remove_message(uuid) to authenticated;

-- the note about an owner request reaches that school's moderators too, like milestones do
create or replace function public.admin_alert() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then (select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'created_at', a.created_at, 'kind', a.kind)
    from admin_alerts a
    where a.cleared_at is null
      and a.created_at > now() - case when a.kind in ('milestone', 'owner') then interval '7 days' else interval '1 day' end
      and (public.is_admin() or (a.kind in ('milestone', 'owner') and a.school_id = (select school_id from profiles where id = auth.uid())))
    order by a.created_at desc limit 1) end
$$;
create or replace function public.admin_alert_clear(a uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then update admin_alerts set cleared_at = now() where id = a;
  elsif public.is_mod() then update admin_alerts set cleared_at = now() where id = a and kind in ('milestone', 'owner') and school_id = (select school_id from profiles where id = auth.uid());
  else raise exception 'team only'; end if;
end $$;
