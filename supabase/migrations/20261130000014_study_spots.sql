-- Study spots: places on campus to work, and a check-in so friends can find you there.

create table public.study_spots (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id),
  name       text not null check (char_length(name) between 2 and 60),
  building   text,
  vibe       text not null default 'quiet' check (vibe in ('quiet', 'group', 'cafe', 'late', 'outside')),
  note       text check (char_length(note) <= 140),
  lat        double precision,
  lng        double precision,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);
alter table public.study_spots enable row level security;
create policy spots_read on public.study_spots for select to authenticated using (school_id = public.my_school());
create policy spots_insert on public.study_spots for insert to authenticated
  with check (public.is_admin() and school_id = public.my_school() and created_by = auth.uid());
create policy spots_delete on public.study_spots for delete to authenticated using (public.is_admin() and school_id = public.my_school());

-- one live check-in per person
create table public.study_checkins (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  spot_id    uuid not null references public.study_spots (id) on delete cascade,
  note       text check (char_length(note) <= 80),
  until      timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.study_checkins enable row level security;
-- you and your friends see who is where; everyone sees only the head count (spot_counts)
create policy study_read on public.study_checkins for select to authenticated
  using (until > now() and (user_id = auth.uid() or (public.are_friends(auth.uid(), user_id) and not public.is_suspended(user_id))));

create or replace function public.study_check_in(spot uuid, minutes int default 120, about text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.study_spots where id = spot and school_id = public.my_school()) then raise exception 'spot not found'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  insert into public.study_checkins (user_id, spot_id, note, until)
  values (auth.uid(), spot, nullif(trim(about), ''), now() + make_interval(mins => least(greatest(minutes, 15), 480)))
  on conflict (user_id) do update set spot_id = excluded.spot_id, note = excluded.note, until = excluded.until, created_at = now();
end $$;

create or replace function public.study_check_out() returns void
language sql security definer set search_path = public as $$
  delete from public.study_checkins where user_id = auth.uid()
$$;

create or replace function public.spot_counts() returns table (spot_id uuid, people int)
language sql stable security definer set search_path = public as $$
  select c.spot_id, count(*)::int from public.study_checkins c join public.study_spots s on s.id = c.spot_id
   where c.until > now() and s.school_id = public.my_school() group by c.spot_id
$$;

grant select, insert, delete on public.study_spots to authenticated;
grant select on public.study_checkins to authenticated;
grant all on public.study_spots, public.study_checkins to service_role;
grant execute on function public.study_check_in(uuid, int, text), public.study_check_out(), public.spot_counts() to authenticated;
