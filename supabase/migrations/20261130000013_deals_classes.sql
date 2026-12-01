-- Student deals, class-year spaces, and the class schedule on your profile.

-- ---------- deals ----------
-- Local businesses' student offers. Admins add them; everyone at the school sees live ones.
create table public.deals (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references public.schools (id),
  business      text not null check (char_length(business) between 2 and 60),
  title         text not null check (char_length(title) between 2 and 40),      -- "15% off", "$1 off drinks"
  detail        text check (char_length(detail) <= 200),
  redeem        text not null default 'show your student id' check (char_length(redeem) <= 80),
  location_name text,
  lat           double precision,
  lng           double precision,
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
alter table public.deals enable row level security;
create policy deals_read on public.deals for select to authenticated
  using (school_id = public.my_school() and ((starts_at <= now() and (ends_at is null or ends_at > now())) or public.is_admin()));
create policy deals_insert on public.deals for insert to authenticated
  with check (public.is_admin() and school_id = public.my_school() and created_by = auth.uid());
create policy deals_update on public.deals for update to authenticated using (public.is_admin() and school_id = public.my_school());
create policy deals_delete on public.deals for delete to authenticated using (public.is_admin() and school_id = public.my_school());

-- ---------- class-year spaces ----------
-- One chat per class year per school. You're added when you set your class year.
alter table public.threads add column class_year smallint;
create unique index threads_class_space on public.threads (school_id, class_year) where class_year is not null;

create or replace function public.join_class_space_for(uid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p public.profiles; t uuid;
begin
  select * into p from public.profiles where id = uid;
  if p.class_year is null then return null; end if;
  -- leave any other year's space (they fixed a typo, or took an extra year)
  delete from public.thread_members m using public.threads th
   where th.id = m.thread_id and m.user_id = uid and th.class_year is not null and th.class_year <> p.class_year;
  select id into t from public.threads where school_id = p.school_id and class_year = p.class_year;
  if t is null then
    insert into public.threads (school_id, kind, name, class_year)
    values (p.school_id, 'group', 'class of ''' || lpad((p.class_year % 100)::text, 2, '0'), p.class_year)
    on conflict (school_id, class_year) where class_year is not null do nothing returning id into t;
    if t is null then select id into t from public.threads where school_id = p.school_id and class_year = p.class_year; end if;
  end if;
  insert into public.thread_members (thread_id, user_id) values (t, uid) on conflict do nothing;
  return t;
end $$;
revoke execute on function public.join_class_space_for(uuid) from authenticated, anon, public;

create or replace function public.my_class_space() returns uuid
language sql security definer set search_path = public as $$
  select public.join_class_space_for(auth.uid())
$$;

create or replace function public.on_class_year_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.class_year is distinct from old.class_year then perform public.join_class_space_for(new.id); end if;
  return new;
end $$;
create trigger class_space_on_year after update of class_year on public.profiles for each row execute function public.on_class_year_change();

-- class spaces aren't ordinary groups: nobody renames them, adds to them, or leaves
create or replace function public.guard_class_space(t uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if (select class_year from public.threads where id = t) is not null then raise exception 'that''s your class space'; end if;
end $$;

create or replace function public.rename_group(t uuid, title text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_thread_member(t) then raise exception 'not in this chat'; end if;
  perform public.guard_class_space(t);
  if char_length(trim(title)) not between 1 and 40 then raise exception 'names are 1 to 40 characters'; end if;
  update public.threads set name = trim(title) where id = t and kind = 'group';
  if not found then raise exception 'only groups can be renamed'; end if;
  perform public.system_message(t, (select full_name from public.profiles where id = auth.uid()) || ' named the group ' || trim(title));
end $$;

create or replace function public.add_to_group(t uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_thread_member(t) or (select kind from public.threads where id = t) <> 'group' then raise exception 'not in this group'; end if;
  perform public.guard_class_space(t);
  if not public.are_friends(auth.uid(), uid) then raise exception 'groups are friends only'; end if;
  if (select count(*) from public.thread_members where thread_id = t) >= 50 then raise exception 'groups hold 50 people'; end if;
  insert into public.thread_members (thread_id, user_id) values (t, uid) on conflict do nothing;
  if found then
    perform public.system_message(t, (select full_name from public.profiles where id = auth.uid()) || ' added ' || (select full_name from public.profiles where id = uid));
  end if;
end $$;

create or replace function public.leave_group(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select kind from public.threads where id = t) <> 'group' then raise exception 'only groups can be left'; end if;
  perform public.guard_class_space(t);
  delete from public.thread_members where thread_id = t and user_id = auth.uid();
  if found then
    perform public.system_message(t, (select full_name from public.profiles where id = auth.uid()) || ' left');
  end if;
  delete from public.threads th where th.id = t and not exists (select 1 from public.thread_members where thread_id = t);
end $$;

-- ---------- class schedule ----------
create table public.class_blocks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 40),
  location   text check (char_length(location) <= 40),
  days       smallint[] not null check (array_length(days, 1) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]::smallint[]),  -- 0 = sunday
  start_min  smallint not null check (start_min between 0 and 1439),
  end_min    smallint not null check (end_min between 1 and 1440),
  created_at timestamptz not null default now(),
  check (end_min > start_min)
);
alter table public.class_blocks enable row level security;
-- yours to edit; friends can see when you're in class (not hidden people)
create policy class_blocks_own on public.class_blocks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy class_blocks_friends on public.class_blocks for select to authenticated
  using (public.are_friends(auth.uid(), user_id) and not public.is_blocked_between(auth.uid(), user_id));

grant select, insert, update, delete on public.deals, public.class_blocks to authenticated;
grant all on public.deals, public.class_blocks to service_role;
grant execute on function public.my_class_space(), public.guard_class_space(uuid) to authenticated;
