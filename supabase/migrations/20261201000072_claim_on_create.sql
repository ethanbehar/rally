-- Officers usually just make their club instead of hunting for the Union's listing of it. So when someone makes a
-- club whose name matches an unclaimed listing at their school, they take over that listing (its web page, link and
-- history) instead of making a duplicate. It goes through the same review as a new club.
create or replace function public.create_org(
  org_name text, org_tagline text default null, org_category text default 'interest',
  org_kind public.org_kind default 'club', org_join public.join_policy default 'open',
  org_listed boolean default true, org_logo text default null, my_title text default 'president'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  o uuid;
  base text := public.slugify(org_name);
  s text := base;
  i int := 1;
begin
  if not public.is_verified(me) then raise exception 'verification required: running an org needs the check'; end if;
  if org_kind = 'official' and org_logo is null then raise exception 'official orgs need a logo'; end if;
  if (select count(*) from public.orgs where created_by = me and status = 'pending') >= 3 then
    raise exception '3 orgs are waiting on review';
  end if;
  select id into o from public.orgs
   where school_id = public.my_school() and unclaimed and status = 'active'
     and (lower(trim(name)) = lower(trim(org_name)) or slug = base)
     and not exists (select 1 from public.org_members m where m.org_id = orgs.id and m.role in ('owner', 'officer'))
   limit 1;
  if o is not null then
    update public.orgs set tagline = coalesce(org_tagline, tagline), category = coalesce(org_category, category), kind = org_kind,
        join_policy = org_join, listed = org_listed, logo_path = coalesce(org_logo, logo_path), created_by = me,
        status = (case when org_listed then 'pending' else 'active' end)::public.org_status
     where id = o;
  else
    while exists (select 1 from public.orgs where school_id = public.my_school() and slug = s) loop
      i := i + 1; s := base || '-' || i;
    end loop;
    insert into public.orgs (school_id, name, slug, initials, tagline, category, kind, join_policy, listed, logo_path, created_by, status)
    values (public.my_school(), trim(org_name), s, public.initials_of(org_name), org_tagline, org_category, org_kind, org_join,
            org_listed, org_logo, me, (case when org_listed then 'pending' else 'active' end)::public.org_status)
    returning id into o;
  end if;
  insert into public.org_members (org_id, user_id, role, title) values (o, me, 'owner', my_title)
    on conflict (org_id, user_id) do update set role = 'owner', status = 'active', title = excluded.title;
  -- every org gets a general channel and an officers channel
  if not exists (select 1 from public.threads where org_id = o and name = 'general') then
    insert into public.threads (school_id, kind, name, org_id, created_by) values (public.my_school(), 'org_channel', 'general', o, me);
  end if;
  if not exists (select 1 from public.threads where org_id = o and officers_only) then
    insert into public.threads (school_id, kind, name, org_id, officers_only, created_by) values (public.my_school(), 'org_channel', 'officers', o, true, me);
  end if;
  insert into public.thread_members (thread_id, user_id) select id, me from public.threads where org_id = o on conflict do nothing;
  return o;
end $$;
