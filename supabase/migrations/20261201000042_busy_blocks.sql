-- A weekly block can be a class or just time you're busy (a work shift, practice).
-- The profile calendar draws the two differently.
alter table public.class_blocks add column if not exists busy boolean not null default false;
update public.class_blocks set busy = true where lower(title) = 'busy' and not busy;

-- Deals: a category to filter by, and a count of students who say they used one.
alter table public.deals add column if not exists category text not null default 'food'
  check (category in ('food', 'coffee', 'shopping', 'services', 'fun'));
alter table public.deals add column if not exists uses integer not null default 0;
create table if not exists public.deal_uses (
  deal_id uuid not null references public.deals (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  used_on date not null default current_date,
  primary key (deal_id, user_id, used_on)
);
alter table public.deal_uses enable row level security;
create policy deal_uses_own on public.deal_uses for select to authenticated using (user_id = auth.uid());

create or replace function public.use_deal(d uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into deal_uses (deal_id, user_id) values (d, auth.uid()) on conflict do nothing;
  if found then update deals set uses = uses + 1 where id = d; end if;
  select uses into n from deals where id = d;
  return coalesce(n, 0);
end $$;
revoke all on function public.use_deal(uuid) from public, anon;
grant execute on function public.use_deal(uuid) to authenticated;

-- Hours on campus: when dining halls, libraries and gyms are open. Admins keep it up to date.
create table if not exists public.campus_hours (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id),
  name       text not null check (char_length(name) between 2 and 60),
  kind       text not null default 'food' check (kind in ('food', 'study', 'gym', 'other')),
  days       smallint[] not null default '{0,1,2,3,4,5,6}',      -- 0 = sunday
  open_min   smallint not null check (open_min between 0 and 1439),
  close_min  smallint not null check (close_min between 1 and 1800),  -- past 1440 means it closes after midnight
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.campus_hours enable row level security;
create policy campus_hours_read on public.campus_hours for select to authenticated using (school_id = public.my_school());
create policy campus_hours_insert on public.campus_hours for insert to authenticated
  with check (public.is_admin() and school_id = public.my_school() and created_by = auth.uid());
create policy campus_hours_delete on public.campus_hours for delete to authenticated using (public.is_admin() and school_id = public.my_school());
grant select, insert, delete on public.campus_hours to authenticated;
