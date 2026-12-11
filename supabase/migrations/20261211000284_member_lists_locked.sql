-- Member lists, locked in the database (they were only hidden on screen). A membership row is visible to people at the
-- same school when any of these hold: it's your own; you're an active member of that org; it's an officer's row;
-- you're friends; you're a mod or admin; or the person hasn't kept "orgs you're in" to friends (privacy.orgs).
-- So someone who keeps their orgs to friends no longer shows up in an org's list for strangers who aren't in it.
-- Counts come from member_count, which counts every active member whoever is looking.

create or replace function public.can_see_membership(o uuid, u uuid, r text) returns boolean
language sql stable security definer set search_path = public as $$
  select u = auth.uid()
      or r <> 'member'
      or exists (select 1 from org_members m where m.org_id = o and m.user_id = auth.uid() and m.status = 'active')
      or public.are_friends(auth.uid(), u)
      or public.is_mod() or public.is_admin()
      or not coalesce((select (p.privacy ->> 'orgs')::boolean from profiles p where p.id = u), false)
$$;
revoke all on function public.can_see_membership(uuid, uuid, text) from public, anon;
grant execute on function public.can_see_membership(uuid, uuid, text) to authenticated, service_role;

drop policy if exists org_members_read on public.org_members;
create policy org_members_read on public.org_members for select to authenticated using (
  exists (select 1 from public.orgs o where o.id = org_members.org_id and o.school_id = public.my_school())
  and public.can_see_membership(org_id, user_id, role::text)
);

-- "120 members" on cards and org pages: every active member, not just the rows you can see
create or replace function public.member_count(o public.orgs) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from org_members m where m.org_id = o.id and m.status = 'active'
$$;
grant execute on function public.member_count(public.orgs) to authenticated, anon, service_role;
