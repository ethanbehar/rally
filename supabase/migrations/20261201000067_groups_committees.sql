-- Student groups and clubs with committees.
-- A group is a club anyone can start without review: a name, channels, events. Private groups are invite-only (a
-- group chat that grew channels); listed groups show in the school's directory under "student groups".
-- A club can have committees (UPAC → Cinema, Comedy, Concerts): each committee is its own club with its own events
-- and chat, shown under the parent, and the parent's officers can run every committee.

alter table public.orgs add column student_group boolean not null default false;
alter table public.orgs add column parent_id uuid references public.orgs (id) on delete set null;
create index on public.orgs (parent_id) where parent_id is not null;
alter table public.orgs add constraint org_not_own_parent check (parent_id is null or parent_id <> id);

-- officers of a parent club are officers of its committees too
create or replace function public.is_org_officer(o uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role(o, uid) in ('officer', 'owner'), false)
      or exists (select 1 from public.orgs c join public.org_members m on m.org_id = c.parent_id
                  where c.id = o and m.user_id = uid and m.role in ('officer', 'owner') and m.status = 'active')
$$;

-- start a group. With `from_chat`, an existing group chat becomes the group's #general and its people its members.
create or replace function public.create_group(group_name text, about_ text default null, listed_ boolean default false, from_chat uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); o uuid; base text := public.slugify(group_name); s text; i int := 1; sch uuid := public.my_school(); th public.threads;
begin
  if me is null then raise exception 'sign in first'; end if;
  if char_length(btrim(coalesce(group_name, ''))) < 2 or char_length(btrim(group_name)) > 60 then raise exception 'give the group a name'; end if;
  if (select count(*) from public.orgs where created_by = me and student_group and created_at > now() - interval '1 day') >= 3 then raise exception 'three new groups a day is the limit'; end if;
  if from_chat is not null then
    select * into th from public.threads where id = from_chat;
    if th.id is null or th.kind <> 'group' or th.class_year is not null or not public.is_thread_member(from_chat, me) then raise exception 'you can only do that with a group chat you''re in'; end if;
  end if;
  s := coalesce(nullif(base, ''), 'group'); 
  while exists (select 1 from public.orgs where school_id = sch and slug = s) loop i := i + 1; s := coalesce(nullif(base, ''), 'group') || '-' || i; end loop;
  insert into public.orgs (school_id, name, slug, initials, about, category, kind, join_policy, listed, created_by, status, student_group)
    values (sch, btrim(group_name), s, public.initials_of(group_name), nullif(btrim(coalesce(about_, '')), ''), 'group', 'club',
            case when listed_ then 'open' else 'invite' end::public.join_policy, coalesce(listed_, false), me, 'active', true)
    returning id into o;
  insert into public.org_members (org_id, user_id, role, title) values (o, me, 'owner', 'started it');
  if th.id is not null then
    update public.threads set kind = 'org_channel', org_id = o, name = 'general' where id = th.id;
    insert into public.org_members (org_id, user_id, role)
      select o, tm.user_id, 'member' from public.thread_members tm where tm.thread_id = th.id and tm.user_id <> me on conflict do nothing;
  else
    insert into public.threads (school_id, kind, name, org_id, created_by) values (sch, 'org_channel', 'general', o, me);
    insert into public.thread_members (thread_id, user_id) select id, me from public.threads where org_id = o;
  end if;
  return o;
end $$;

-- a group's owner can list it in the directory or take it back to invite-only
create or replace function public.set_group_listed(o uuid, listed_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  update public.orgs set listed = listed_, join_policy = case when listed_ then 'open' else 'invite' end::public.join_policy where id = o and student_group;
end $$;

-- ---------- committees ----------
create table public.committee_requests (
  child_id     uuid not null references public.orgs (id) on delete cascade,
  parent_id    uuid not null references public.orgs (id) on delete cascade,
  requested_by uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (child_id, parent_id)
);
alter table public.committee_requests enable row level security;
create policy committee_requests_read on public.committee_requests for select to authenticated
  using (public.is_org_officer(child_id) or public.is_org_officer(parent_id) or public.is_admin());

-- a club asks to become a committee of another club at the same school
create or replace function public.request_parent(child uuid, parent uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c public.orgs; p public.orgs;
begin
  select * into c from public.orgs where id = child; select * into p from public.orgs where id = parent;
  if c.id is null or p.id is null or c.school_id <> p.school_id then raise exception 'not found'; end if;
  if c.id = p.id or p.parent_id is not null then raise exception 'pick a club that isn''t itself a committee'; end if;
  if not public.org_role(child) in ('officer', 'owner') then raise exception 'officers only'; end if;
  insert into public.committee_requests (child_id, parent_id, requested_by) values (child, parent, auth.uid()) on conflict do nothing;
  insert into public.notifications (user_id, kind, title, body, link)
    select m.user_id, 'system', c.name || ' wants to be a committee of ' || p.name, 'approve it in your club tools', '/org/manage/' || p.id
      from public.org_members m where m.org_id = p.id and m.role in ('officer', 'owner');
end $$;

-- the parent's officers (or an admin) approve or decline; an admin can also link two clubs directly
create or replace function public.decide_parent(child uuid, parent uuid, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.org_role(parent) in ('officer', 'owner') or public.is_admin()) then raise exception 'the parent club''s officers decide'; end if;
  delete from public.committee_requests where child_id = child and parent_id = parent;
  if ok then
    if not exists (select 1 from public.orgs where id = parent and parent_id is null) then raise exception 'that club is itself a committee'; end if;
    update public.orgs set parent_id = parent where id = child and school_id = (select school_id from public.orgs where id = parent);
  end if;
end $$;
create or replace function public.leave_parent(child uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p uuid;
begin
  select parent_id into p from public.orgs where id = child;
  if not (public.org_role(child) in ('officer', 'owner') or (p is not null and public.org_role(p) in ('officer', 'owner')) or public.is_admin()) then raise exception 'officers only'; end if;
  update public.orgs set parent_id = null where id = child;
end $$;

-- a club's committees and its parent, for the club page
create or replace function public.org_family(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'parent', (select jsonb_build_object('id', p.id, 'name', p.name, 'logo_path', p.logo_path, 'color', p.color) from public.orgs g join public.orgs p on p.id = g.parent_id where g.id = o),
    'committees', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'tagline', c.tagline, 'logo_path', c.logo_path, 'color', c.color,
        'members', (select count(*) from public.org_members m where m.org_id = c.id and m.status = 'active')) order by c.name)
      from public.orgs c where c.parent_id = o and c.status = 'active'), '[]'::jsonb),
    'requests', case when public.is_org_officer(o) then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)) from public.committee_requests r join public.orgs c on c.id = r.child_id where r.parent_id = o), '[]'::jsonb) else '[]'::jsonb end)
$$;

-- following a parent club follows its committees' events too
create or replace function public.org_ids_in_family(o uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select o union select id from public.orgs where parent_id = o
$$;

-- ---------- the public directory knows about groups and committees ----------
create or replace function public.public_club_directory(short text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('school', jsonb_build_object('short', s.short_name, 'name', s.name, 'city', s.city),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'category', o.category, 'kind', o.kind,
        'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed, 'group', o.student_group,
        'parent', (select p.name from public.orgs p where p.id = o.parent_id),
        'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active')) order by lower(o.name))
      from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed and o.slug not like 'demo-%'), '[]'::jsonb))
  from public.schools s where lower(s.short_name) = lower(short)
$$;

create or replace function public.public_club(short text, club text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'about', o.about, 'category', o.category, 'kind', o.kind,
    'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed, 'source_url', o.source_url, 'page', coalesce(o.page, '{}'::jsonb), 'group', o.student_group,
    'school', s.short_name, 'school_name', s.name, 'city', s.city,
    'parent', (select jsonb_build_object('slug', p.slug, 'name', p.name) from public.orgs p where p.id = o.parent_id and p.listed),
    'committees', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name, 'tagline', c.tagline) order by c.name) from public.orgs c where c.parent_id = o.id and c.status = 'active' and c.listed), '[]'::jsonb),
    'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path, 'org', e.org_name) order by e.starts_at)
       from (select e.*, g.name as org_name from public.events e join public.orgs g on g.id = e.org_id
              where e.org_id in (select public.org_ids_in_family(o.id)) and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
               and (e.publish_at is null or e.publish_at <= now()) order by e.starts_at limit 10) e), '[]'::jsonb))
  from public.orgs o join public.schools s on s.id = o.school_id
  where lower(s.short_name) = lower(short) and o.slug = lower(club) and o.status = 'active' and o.listed and o.slug not like 'demo-%'
$$;

-- ---------- RPI: UPAC and its committees ----------
do $$
declare sch uuid; up uuid;
begin
  select id into sch from public.schools where short_name = 'RPI' order by created_at limit 1;
  if sch is null or not exists (select 1 from public.orgs where school_id = sch and slug = 'upac-cinema') then return; end if;
  select id into up from public.orgs where school_id = sch and slug = 'upac';
  if up is null then
    insert into public.orgs (school_id, name, slug, initials, tagline, category, kind, color, join_policy, listed, status, unclaimed, source_url, created_at)
      values (sch, 'UPAC', 'upac', 'UP', 'Union programs: cinema, comedy, concerts', 'campus', 'club', '#ffd5d8', 'open', true, 'active', true,
              'https://union.rpi.edu/club-directory/upac-general', timestamptz '2026-09-01') returning id into up;
  end if;
  update public.orgs set parent_id = up where school_id = sch and slug in ('upac-cinema', 'upac-comedy', 'upac-concerts', 'upac-general') and parent_id is null;
end $$;

grant execute on function public.create_group(text, text, boolean, uuid), public.set_group_listed(uuid, boolean), public.request_parent(uuid, uuid),
  public.decide_parent(uuid, uuid, boolean), public.leave_parent(uuid), public.org_family(uuid) to authenticated;
grant execute on function public.public_club_directory(text), public.public_club(text, text), public.org_ids_in_family(uuid) to anon, authenticated;
