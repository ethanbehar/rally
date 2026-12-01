-- "reserve" on move-out swap items, and a place to ask for another school or community.

alter table public.listings add column reserved_by uuid references public.profiles (id) on delete set null;
alter table public.listings add column reserved_at timestamptz;

-- one person holds an item at a time; holding it again lets go. the seller can clear a hold.
create or replace function public.reserve_listing(l uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); row public.listings;
begin
  select * into row from public.listings where id = l for update;
  if row.id is null or row.status <> 'active' then raise exception 'this listing is gone'; end if;
  if row.school_id <> public.my_school() then raise exception 'not available'; end if;
  if row.seller_id = me then
    update public.listings set reserved_by = null, reserved_at = null where id = l;
    return 'cleared';
  end if;
  if public.is_blocked_between(me, row.seller_id) then raise exception 'not available'; end if;
  if row.reserved_by = me then
    update public.listings set reserved_by = null, reserved_at = null where id = l;
    return 'released';
  end if;
  if row.reserved_by is not null then raise exception 'someone already reserved this'; end if;
  update public.listings set reserved_by = me, reserved_at = now() where id = l;
  insert into public.notifications (user_id, kind, title, link)
    values (row.seller_id, 'listing', (select full_name from public.profiles where id = me) || ' reserved ' || row.title, '/market');
  return 'reserved';
end $$;
grant execute on function public.reserve_listing(uuid) to authenticated;

create table public.community_requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 80),
  created_at timestamptz not null default now()
);
alter table public.community_requests enable row level security;
create policy community_requests_mine on public.community_requests for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
