-- Services you can book (tutoring, haircuts, photos…), interests on profiles, and the
-- yearly move to alumni.

-- ---------- interests ----------
alter table public.profiles add column interests text[] not null default '{}'
  check (coalesce(array_length(interests, 1), 0) <= 8);

create or replace view public.profile_cards with (security_invoker = true) as
  select p.id, p.school_id,
         case when f.hide_name and p.id <> auth.uid() then 'Rally member' else p.full_name end as full_name,
         case when f.hide_photo and p.id <> auth.uid() then null else p.avatar_path end as avatar_path,
         p.class_year, p.major, p.pronouns, p.bio, p.hometown, p.verified, p.role, p.interests
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;

-- ---------- services ----------
create table public.services (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references public.schools (id),
  provider_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title        text not null check (char_length(title) between 3 and 60),
  description  text check (char_length(description) <= 500),
  category     text not null default 'other' check (category in ('tutoring', 'hair', 'photo', 'tech', 'moving', 'music', 'other')),
  price_cents  integer not null check (price_cents between 0 and 50000),
  duration_min smallint not null default 30 check (duration_min between 10 and 480),
  location_name text,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
create table public.service_slots (
  id         uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  starts_at  timestamptz not null,
  booked_by  uuid references public.profiles (id) on delete set null,
  booked_at  timestamptz,
  note       text check (char_length(note) <= 200),
  unique (service_id, starts_at)
);
create index service_slots_open on public.service_slots (service_id, starts_at) where booked_by is null;
alter table public.services enable row level security;
alter table public.service_slots enable row level security;

create policy services_read on public.services for select to authenticated
  using (school_id = public.my_school() and (active or provider_id = auth.uid()) and not public.is_blocked_between(auth.uid(), provider_id));
create policy services_insert on public.services for insert to authenticated
  with check (school_id = public.my_school() and provider_id = auth.uid());
create policy services_update on public.services for update to authenticated using (provider_id = auth.uid()) with check (provider_id = auth.uid());
create policy services_delete on public.services for delete to authenticated using (provider_id = auth.uid());
create trigger no_suspended_services before insert on public.services for each row execute function public.block_suspended();

-- open slots are visible to the school; a booked slot only to the two people in it
create policy slots_read on public.service_slots for select to authenticated
  using (exists (select 1 from public.services s where s.id = service_id and s.school_id = public.my_school()
                 and (s.provider_id = auth.uid() or booked_by = auth.uid() or (booked_by is null and s.active))));
create policy slots_insert on public.service_slots for insert to authenticated
  with check (booked_by is null and exists (select 1 from public.services s where s.id = service_id and s.provider_id = auth.uid()));
create policy slots_delete on public.service_slots for delete to authenticated
  using (booked_by is null and exists (select 1 from public.services s where s.id = service_id and s.provider_id = auth.uid()));

-- booking opens a DM with the provider so the two can sort out details; payment is in person for now
create or replace function public.book_slot(slot uuid, note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sv public.services; sl public.service_slots; t uuid; me uuid := auth.uid();
begin
  select * into sl from public.service_slots where id = slot for update;
  select * into sv from public.services where id = sl.service_id and school_id = public.my_school() and active;
  if sv.id is null then raise exception 'that opening isn''t available'; end if;
  if sv.provider_id = me then raise exception 'that''s your own service'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if public.is_blocked_between(me, sv.provider_id) then raise exception 'that opening isn''t available'; end if;
  if sl.booked_by is not null then raise exception 'someone just took that time'; end if;
  if sl.starts_at < now() then raise exception 'that time has passed'; end if;
  update public.service_slots set booked_by = me, booked_at = now(), note = book_slot.note where id = slot;
  t := public.start_dm(sv.provider_id);
  perform public.system_message(t, (select full_name from public.profiles where id = me) || ' booked ' || sv.title,
    jsonb_build_object('type', 'booking', 'service_id', sv.id, 'slot_id', slot, 'starts_at', sl.starts_at));
  insert into public.notifications (user_id, kind, title, link)
  values (sv.provider_id, 'booking', (select full_name from public.profiles where id = me) || ' booked ' || sv.title, '/chat/' || t);
  return t;
end $$;

-- either side can cancel; the time opens up again
create or replace function public.cancel_booking(slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sv public.services; sl public.service_slots; me uuid := auth.uid(); other uuid;
begin
  select * into sl from public.service_slots where id = slot for update;
  select * into sv from public.services where id = sl.service_id;
  if sl.booked_by is null or me not in (sl.booked_by, sv.provider_id) then raise exception 'booking not found'; end if;
  other := case when me = sv.provider_id then sl.booked_by else sv.provider_id end;
  update public.service_slots set booked_by = null, booked_at = null, note = null where id = slot;
  insert into public.notifications (user_id, kind, title, link)
  values (other, 'booking', (select full_name from public.profiles where id = me) || ' cancelled ' || sv.title, '/service/' || sv.id);
end $$;

-- ---------- alumni ----------
-- Runs daily. From July 1 of your class year you become an alum, and sign-in moves to the
-- personal email you gave (the school one stops receiving codes a few weeks after graduation).
create or replace function public.graduate_class() returns integer
language plpgsql security definer set search_path = public, auth as $$
declare p record; n integer := 0;
begin
  perform set_config('rally.bypass', 'on', true);
  for p in select id, personal_email from public.profiles
            where role = 'student' and class_year is not null and deleted_at is null
              and make_date(class_year, 7, 1) <= current_date loop
    update public.profiles set role = 'alum' where id = p.id;
    if p.personal_email is not null and not exists (select 1 from auth.users u where lower(u.email) = lower(p.personal_email::text)) then
      update auth.users set email = p.personal_email::text where id = p.id;
      if to_regclass('auth.identities') is not null then
        execute 'update auth.identities set identity_data = identity_data || jsonb_build_object(''email'', $1::text) where user_id = $2 and provider = ''email'''
          using p.personal_email, p.id;
      end if;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.graduate_class() from authenticated, anon, public;

-- alumni can't change class year back to dodge it, and nobody can set their own role (already protected)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('rally-graduate', '15 9 * * *', 'select public.graduate_class()');
  end if;
exception when others then
  raise notice 'pg_cron not available; schedule graduate_class() another way';
end $$;

grant select, insert, update, delete on public.services, public.service_slots to authenticated;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.system_message(uuid, text, jsonb), public.complete_task_internal(uuid, boolean),
  public.auto_confirm_due_tasks(), public.approve_verification(uuid), public.hook_before_user_created(jsonb),
  public.graduate_class() from authenticated;

-- works whether or not the project grants API access to new tables automatically
grant select on public.admins to authenticated;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
