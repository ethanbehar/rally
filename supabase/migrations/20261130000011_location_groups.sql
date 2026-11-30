-- "Only groups I pick" for location: named groups of friends. With location_mode = 'groups',
-- only people in one of your switched-on groups can see where you are.

create table public.share_groups (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 30),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.share_group_members (
  group_id uuid not null references public.share_groups (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (group_id, user_id)
);
alter table public.share_groups enable row level security;
alter table public.share_group_members enable row level security;
-- only the owner ever sees a group: nobody learns which list they're on
create policy share_groups_own on public.share_groups for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy share_members_own on public.share_group_members for all to authenticated
  using (exists (select 1 from public.share_groups g where g.id = group_id and g.owner_id = auth.uid()))
  with check (exists (select 1 from public.share_groups g where g.id = group_id and g.owner_id = auth.uid())
              and public.are_friends(auth.uid(), user_id));

create or replace function public.can_see_location(owner uuid, viewer uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = viewer or (
    public.are_friends(owner, viewer)
    and not public.is_suspended(owner)
    and case (select location_mode from public.profiles where id = owner)
          when 'friends' then true
          when 'groups' then exists (
            select 1 from public.share_groups g join public.share_group_members m on m.group_id = g.id
             where g.owner_id = owner and g.active and m.user_id = viewer)
          else false
        end)
$$;

drop policy locations_read on public.user_locations;
create policy locations_read on public.user_locations for select to authenticated
  using (user_id = auth.uid() or (public.can_see_location(user_id) and updated_at > now() - interval '2 hours'));

-- unfriending removes someone from your groups
create or replace function public.prune_share_groups() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.share_group_members m using public.share_groups g
   where g.id = m.group_id and ((g.owner_id = old.requester_id and m.user_id = old.addressee_id) or (g.owner_id = old.addressee_id and m.user_id = old.requester_id));
  return old;
end $$;
create trigger prune_share_groups after delete on public.friendships for each row execute function public.prune_share_groups();

grant select, insert, update, delete on public.share_groups, public.share_group_members to authenticated;
