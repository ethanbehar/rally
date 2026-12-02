-- NYU gets its own campus (until now nyu.edu addresses landed in RPI), and admins can look at any school.

-- ---------- NYU ----------
insert into public.schools (name, short_name, email_domains, city, lat, lng)
  select 'New York University', 'NYU', '{nyu.edu}', 'New York, NY', 40.7295, -73.9965
  where not exists (select 1 from public.schools where short_name = 'NYU')
    and exists (select 1 from public.schools where short_name = 'RPI');   -- only where Rally is already running (not in a blank test database)
update public.schools set email_domains = array_remove(email_domains, 'nyu.edu')
  where short_name <> 'NYU' and 'nyu.edu' = any (email_domains);

-- move the nyu.edu people over, and take back the RPI sample crew they were given
do $$
declare nyu uuid; r record;
begin
  select id into nyu from public.schools where short_name = 'NYU';
  perform set_config('rally.bypass', 'on', true);
  for r in select id from public.profiles where lower(school_email) like '%@nyu.edu' and school_id <> nyu loop
    delete from public.friendships f using public.profiles d
      where d.school_email like 'demo.%' and ((f.requester_id = d.id and f.addressee_id = r.id) or (f.addressee_id = d.id and f.requester_id = r.id));
    delete from public.share_group_members m using public.share_groups g where g.id = m.group_id and g.owner_id = r.id;
    delete from public.share_groups where owner_id = r.id and name in ('roommates', 'rocket society', 'study group', 'intramural team');
    delete from public.notifications where user_id = r.id and sample;
    delete from public.org_members m using public.orgs o where o.id = m.org_id and m.user_id = r.id and o.slug like 'demo-%';
    delete from public.user_locations where user_id = r.id;
    update public.profiles set school_id = nyu where id = r.id;
  end loop;
  perform set_config('rally.bypass', 'off', true);
end $$;

-- ---------- admins can switch schools ----------
-- Everything that asks "which school is this person in" goes through my_school(). For an admin who picked another
-- school to look at, it answers with that school, so every page, post and mod action follows. Everyone else is
-- unaffected: the column is ignored unless the person is an admin.
alter table public.profiles add column view_school_id uuid references public.schools (id) on delete set null;

create or replace function public.my_school() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(case when p.view_school_id is not null and exists (select 1 from public.admins a where a.user_id = p.id) then p.view_school_id end, p.school_id)
    from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.admin_view_school(s uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if s is not null and not exists (select 1 from public.schools where id = s) then raise exception 'not found'; end if;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set view_school_id = case when s = school_id then null else s end where id = auth.uid();
end $$;

-- the school the app is showing right now (your own, or the one an admin switched to)
create or replace function public.current_school() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(s) || jsonb_build_object('home', s.id = p.school_id)
    from public.profiles p join public.schools s on s.id = public.my_school() where p.id = auth.uid()
$$;

create or replace function public.admin_schools() returns table (id uuid, name text, short_name text, home boolean, viewing boolean, people int)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.short_name, s.id = p.school_id, s.id = public.my_school(),
         (select count(*)::int from public.profiles x where x.school_id = s.id and x.school_email not like 'demo.%' and x.deleted_at is null)
    from public.schools s, public.profiles p
   where p.id = auth.uid() and public.is_admin()
   order by s.id = p.school_id desc, s.name
$$;

revoke all on function public.admin_view_school(uuid), public.admin_schools(), public.current_school() from public, anon;
grant execute on function public.admin_view_school(uuid), public.admin_schools(), public.current_school() to authenticated;
