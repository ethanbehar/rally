-- Officers make, rename and remove channels in their org; saved places on the map; and a fuller
-- service page (tags, a link, photos).

create or replace function public.create_org_channel(o uuid, channel_name text, officers boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare org public.orgs; tid uuid; nm text := lower(regexp_replace(trim(coalesce(channel_name, '')), '\s+', '-', 'g'));
begin
  select * into org from public.orgs where id = o;
  if org.id is null or not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if char_length(nm) < 2 or char_length(nm) > 24 then raise exception 'channel names are 2 to 24 characters'; end if;
  if (select count(*) from public.threads where org_id = o and kind = 'org_channel') >= 12 then raise exception 'that''s the most channels an org can have'; end if;
  if exists (select 1 from public.threads where org_id = o and kind = 'org_channel' and name = nm) then raise exception 'there''s already a channel with that name'; end if;
  insert into public.threads (school_id, kind, name, org_id, officers_only, created_by) values (org.school_id, 'org_channel', nm, o, coalesce(officers, false), auth.uid()) returning id into tid;
  insert into public.thread_members (thread_id, user_id)
    select tid, m.user_id from public.org_members m
    where m.org_id = o and m.status = 'active' and (not coalesce(officers, false) or m.role in ('officer', 'owner'))
    on conflict do nothing;
  return tid;
end $$;

create or replace function public.rename_org_channel(t uuid, channel_name text) returns void
language plpgsql security definer set search_path = public as $$
declare th public.threads; nm text := lower(regexp_replace(trim(coalesce(channel_name, '')), '\s+', '-', 'g'));
begin
  select * into th from public.threads where id = t and kind = 'org_channel';
  if th.id is null or not public.is_org_officer(th.org_id) then raise exception 'officers only'; end if;
  if char_length(nm) < 2 or char_length(nm) > 24 then raise exception 'channel names are 2 to 24 characters'; end if;
  update public.threads set name = nm where id = t;
end $$;

create or replace function public.delete_org_channel(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare th public.threads;
begin
  select * into th from public.threads where id = t and kind = 'org_channel';
  if th.id is null or not public.is_org_officer(th.org_id) then raise exception 'officers only'; end if;
  if (select count(*) from public.threads where org_id = th.org_id and kind = 'org_channel') <= 1 then raise exception 'an org keeps at least one channel'; end if;
  delete from public.threads where id = t;
end $$;
grant execute on function public.create_org_channel(uuid, text, boolean), public.rename_org_channel(uuid, text), public.delete_org_channel(uuid) to authenticated;

create table public.saved_places (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  lat        double precision not null,
  lng        double precision not null,
  created_at timestamptz not null default now()
);
alter table public.saved_places enable row level security;
create policy saved_places_mine on public.saved_places for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.services add column tags text[] not null default '{}' check (coalesce(array_length(tags, 1), 0) <= 6);
alter table public.services add column link text check (char_length(link) <= 200);
alter table public.services add column photo_paths text[] not null default '{}' check (coalesce(array_length(photo_paths, 1), 0) <= 6);
