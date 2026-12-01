-- Move-out swap and off-campus housing: things students list for each other.
-- Money changes hands in person; Rally only connects the two people.

create table public.listings (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references public.schools (id),
  seller_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind           text not null check (kind in ('item', 'sublet')),
  title          text not null check (char_length(title) between 3 and 60),
  description    text check (char_length(description) <= 600),
  price_cents    integer not null check (price_cents between 0 and 1000000),   -- items: price · sublets: per month · 0 = free
  category       text not null default 'other' check (category in ('furniture', 'electronics', 'books', 'kitchen', 'clothes', 'bike', 'room', 'apartment', 'other')),
  photo_paths    text[] not null default '{}' check (coalesce(array_length(photo_paths, 1), 0) <= 6),
  location_name  text,
  available_from date,
  available_to   date,
  status         text not null default 'active' check (status in ('active', 'gone')),
  created_at     timestamptz not null default now(),
  check (available_to is null or available_from is null or available_to >= available_from)
);
create index listings_feed on public.listings (school_id, kind, created_at desc) where status = 'active';
alter table public.listings enable row level security;
create policy listings_read on public.listings for select to authenticated
  using (school_id = public.my_school() and (seller_id = auth.uid()
         or (status = 'active' and not public.is_blocked_between(auth.uid(), seller_id) and not public.is_suspended(seller_id))));
create policy listings_insert on public.listings for insert to authenticated
  with check (school_id = public.my_school() and seller_id = auth.uid());
create policy listings_update on public.listings for update to authenticated using (seller_id = auth.uid()) with check (seller_id = auth.uid() and school_id = public.my_school());
create policy listings_delete on public.listings for delete to authenticated using (seller_id = auth.uid());
create trigger no_suspended_listings before insert on public.listings for each row execute function public.block_suspended();

grant select, insert, update, delete on public.listings to authenticated;
grant all on public.listings to service_role;
