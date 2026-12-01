-- Rooms with hand-picked members and an end date, a map pin on housing listings, and saying where you are by name.

alter table public.threads add column ends_at timestamptz;
alter table public.listings add column lat double precision;
alter table public.listings add column lng double precision;

create or replace function public.create_org_room(o uuid, room_name text, members uuid[], ends timestamptz default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare org public.orgs; tid uuid; nm text := lower(regexp_replace(trim(coalesce(room_name, '')), '\s+', '-', 'g'));
begin
  select * into org from public.orgs where id = o;
  if org.id is null or not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if char_length(nm) < 2 or char_length(nm) > 24 then raise exception 'room names are 2 to 24 characters'; end if;
  if coalesce(array_length(members, 1), 0) < 1 then raise exception 'pick at least one person'; end if;
  if ends is not null and ends < now() then raise exception 'pick an end date in the future'; end if;
  -- rooms past their end date are cleared whenever a new one is made
  delete from public.threads where org_id = o and kind = 'org_channel' and ends_at is not null and ends_at < now();
  if (select count(*) from public.threads where org_id = o and kind = 'org_channel') >= 12 then raise exception 'that''s the most channels an org can have'; end if;
  if exists (select 1 from public.threads where org_id = o and kind = 'org_channel' and name = nm) then raise exception 'there''s already one with that name'; end if;
  insert into public.threads (school_id, kind, name, org_id, officers_only, created_by, ends_at) values (org.school_id, 'org_channel', nm, o, false, auth.uid(), ends) returning id into tid;
  insert into public.thread_members (thread_id, user_id)
    select tid, m.user_id from public.org_members m
    where m.org_id = o and m.status = 'active' and (m.user_id = any (members) or m.user_id = auth.uid())
    on conflict do nothing;
  return tid;
end $$;

create or replace function public.sweep_org_rooms(o uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.threads where org_id = o and kind = 'org_channel' and ends_at is not null and ends_at < now() and public.is_org_officer(o);
$$;

-- "i'm at …": name where you are without changing who can see you
create or replace function public.set_place_name(place text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.user_locations set place_name = nullif(left(trim(coalesce(place, '')), 40), ''), updated_at = now() where user_id = auth.uid();
  if not found then raise exception 'turn on location sharing first'; end if;
end $$;
grant execute on function public.create_org_room(uuid, text, uuid[], timestamptz), public.sweep_org_rooms(uuid), public.set_place_name(text) to authenticated;
