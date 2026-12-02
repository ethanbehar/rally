-- Signing up for an event: a note for the organizers, guests, and what to bring.
alter table public.events add column if not exists what_to_bring text check (char_length(what_to_bring) <= 200);
alter table public.events add column if not exists guests_max integer not null default 0 check (guests_max between 0 and 10);

create table public.event_signups (
  event_id    uuid not null references public.events (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  note        text check (char_length(note) <= 400),
  first_time  boolean not null default false,
  can_message boolean not null default true,
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.event_signups enable row level security;
-- yours, and the organizers' for their own events
create policy event_signups_read on public.event_signups for select to authenticated
  using (user_id = auth.uid() or public.is_event_host(event_id));

create table public.event_guests (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  host_user_id  uuid not null references public.profiles (id) on delete cascade,   -- who is bringing them
  name          text not null check (char_length(name) between 2 and 60),
  guest_user_id uuid references public.profiles (id) on delete set null,           -- set when the guest is on rally
  status        text not null default 'unconfirmed' check (status in ('unconfirmed', 'confirmed', 'declined')),
  created_at    timestamptz not null default now()
);
create index on public.event_guests (event_id);
create index on public.event_guests (guest_user_id);
alter table public.event_guests enable row level security;
create policy event_guests_read on public.event_guests for select to authenticated
  using (host_user_id = auth.uid() or guest_user_id = auth.uid() or public.is_event_host(event_id));

create or replace function public.sign_up(e uuid, note text default null, first_time boolean default false, can_message boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.rsvp(e, 'going');   -- seat limit and closing time are checked there
  insert into public.event_signups (event_id, user_id, note, first_time, can_message)
  values (e, auth.uid(), nullif(left(trim(coalesce(note, '')), 400), ''), coalesce(first_time, false), coalesce(can_message, true))
  on conflict (event_id, user_id) do update set note = excluded.note, first_time = excluded.first_time, can_message = excluded.can_message;
end $$;

create or replace function public.cancel_signup(e uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.event_guests where event_id = e and host_user_id = auth.uid();
  delete from public.event_signups where event_id = e and user_id = auth.uid();
  delete from public.event_rsvps where event_id = e and user_id = auth.uid();
end $$;

-- bring someone. Just a name works; if they're on rally (same school) they're asked to confirm.
create or replace function public.add_guest(e uuid, guest_name text, guest uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare ev public.events; me uuid := auth.uid(); n int; gid uuid; nm text; mine text;
begin
  select * into ev from public.events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if not exists (select 1 from public.event_rsvps where event_id = e and user_id = me and status = 'going') then raise exception 'sign up first, then add a guest'; end if;
  select count(*) into n from public.event_guests where event_id = e and host_user_id = me and status <> 'declined';
  if n >= ev.guests_max then raise exception '%', case when ev.guests_max = 0 then 'this one doesn''t take guests' else 'that''s the most guests you can bring' end; end if;
  if guest is not null then
    if guest = me then raise exception 'that is you'; end if;
    select full_name into nm from public.profiles where id = guest and school_id = ev.school_id and deleted_at is null;
    if nm is null or public.is_blocked_between(me, guest) then raise exception 'couldn''t add them'; end if;
    if exists (select 1 from public.event_guests where event_id = e and guest_user_id = guest and status <> 'declined') then raise exception 'they''re already someone''s guest'; end if;
  end if;
  insert into public.event_guests (event_id, host_user_id, name, guest_user_id)
  values (e, me, left(trim(coalesce(nm, guest_name)), 60), guest) returning id into gid;
  if guest is not null then
    select full_name into mine from public.profiles where id = me;
    perform public.notify(guest, 'guest', split_part(mine, ' ', 1) || ' added you as their guest', '/event/' || e::text || '?guest=' || gid::text, ev.title || ' · tap to confirm');
  end if;
  return gid;
end $$;

create or replace function public.answer_guest(g uuid, yes boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.event_guests; nm text;
begin
  select * into r from public.event_guests where id = g and guest_user_id = auth.uid();
  if r.id is null then raise exception 'that invite isn''t yours'; end if;
  update public.event_guests set status = case when yes then 'confirmed' else 'declined' end where id = g;
  select full_name into nm from public.profiles where id = auth.uid();
  perform public.notify(r.host_user_id, 'guest', split_part(nm, ' ', 1) || case when yes then ' confirmed as your guest' else ' can''t make it as your guest' end, '/event/' || r.event_id::text);
  if yes then
    insert into public.event_rsvps (event_id, user_id, status) values (r.event_id, auth.uid(), 'going')
    on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
  end if;
end $$;

create or replace function public.remove_guest(g uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.event_guests where id = g and (host_user_id = auth.uid() or public.is_event_host(event_id));
$$;

-- find someone at my school by name (for adding a guest)
create or replace function public.find_people(q text) returns table (id uuid, full_name text, avatar_path text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.avatar_path from public.profiles p
   where length(trim(coalesce(q, ''))) >= 2 and p.school_id = public.my_school() and p.onboarded and p.deleted_at is null
     and p.id <> auth.uid() and p.full_name ilike '%' || replace(replace(trim(q), '%', ''), '_', '') || '%'
     and not public.is_blocked_between(auth.uid(), p.id)
   order by (p.full_name ilike trim(q) || '%') desc, p.full_name limit 8;
$$;

revoke all on function public.sign_up(uuid, text, boolean, boolean), public.cancel_signup(uuid), public.add_guest(uuid, text, uuid), public.answer_guest(uuid, boolean), public.remove_guest(uuid), public.find_people(text) from public, anon;
grant execute on function public.sign_up(uuid, text, boolean, boolean), public.cancel_signup(uuid), public.add_guest(uuid, text, uuid), public.answer_guest(uuid, boolean), public.remove_guest(uuid), public.find_people(text) to authenticated;

-- a sample sign-up post, like the prototype's build day
do $$
declare og uuid; own uuid; sch uuid;
begin
  select o.id, o.created_by, o.school_id into og, own, sch from public.orgs o where o.slug = 'demo-outing' limit 1;
  if og is null or exists (select 1 from public.events where org_id = og and title like 'Need 4 more people%') then return; end if;
  insert into public.events (school_id, org_id, title, description, starts_at, location_name, capacity, signup_required, what_to_bring, guests_max, created_by, created_at)
  values (sch, og, 'Need 4 more people for Saturday''s build', 'No experience needed, lunch is on us.',
          date_trunc('day', now()) + make_interval(days => ((6 - extract(dow from now())::int + 7) % 7) + 0) + interval '14 hours', 'bus from the Union', 12, true,
          'closed-toe shoes · they have gloves and aprons', 2, own, now() - interval '20 minutes');
end $$;
