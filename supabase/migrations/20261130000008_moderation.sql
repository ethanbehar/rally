-- Moderation: a small set of admins (you) review reports, hide content, suspend accounts
-- and approve new orgs. Add yourself after signing up:
--   insert into admins (user_id) select id from profiles where school_email = 'YOU@rpi.edu';

create table public.admins (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy admins_self on public.admins for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = uid)
$$;

alter table public.profiles add column suspended_at timestamptz;
alter table public.profiles add column suspended_reason text;

create or replace function public.is_suspended(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select suspended_at is not null from public.profiles where id = uid), false)
$$;

-- suspended accounts disappear for everyone else and can't write
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or (school_id = public.my_school() and deleted_at is null and suspended_at is null
         and not public.is_blocked_between(auth.uid(), id)));

create or replace function public.block_suspended() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and auth.role() = 'authenticated' and public.is_suspended(auth.uid()) then
    raise exception 'your account is paused · email support';
  end if;
  return new;
end $$;
create trigger no_suspended_messages before insert on public.messages for each row execute function public.block_suspended();
create trigger no_suspended_posts    before insert on public.posts    for each row execute function public.block_suspended();
create trigger no_suspended_events   before insert on public.events   for each row execute function public.block_suspended();
create trigger no_suspended_tasks    before insert on public.tasks    for each row execute function public.block_suspended();
create trigger no_suspended_pins     before insert on public.pins     for each row execute function public.block_suspended();
create trigger no_suspended_comments before insert on public.comments for each row execute function public.block_suspended();

-- the queue: open reports with a short description of what was reported
create or replace function public.mod_queue()
returns table (id uuid, created_at timestamptz, reason public.report_reason, details text, target_type public.target_type,
               target_id uuid, reporter text, summary text, report_count int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
  select r.id, r.created_at, r.reason, r.details, r.target_type, r.target_id,
         (select full_name from public.profiles p where p.id = r.reporter_id),
         case r.target_type
           when 'profile' then (select full_name from public.profiles p where p.id = r.target_id)
           when 'event'   then (select title from public.events e where e.id = r.target_id)
           when 'post'    then (select coalesce(title, left(body, 80)) from public.posts p where p.id = r.target_id)
           when 'task'    then (select title from public.tasks t where t.id = r.target_id)
           when 'pin'     then (select body from public.pins p where p.id = r.target_id)
           when 'message' then (select left(body, 80) from public.messages m where m.id = r.target_id)
           when 'org'     then (select name from public.orgs o where o.id = r.target_id)
         end,
         (select count(*)::int from public.reports r2 where r2.target_type = r.target_type and r2.target_id = r.target_id and r2.status = 'open')
  from public.reports r
  where r.status = 'open' and exists (select 1 from public.profiles me where me.id = auth.uid())
  order by r.created_at desc;
end $$;

-- act on a report: 'dismiss', 'hide' (remove the content) or 'suspend' (pause the account behind it)
create or replace function public.mod_resolve(report_id uuid, action text, note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.reports;
  owner uuid;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into r from public.reports where id = report_id;
  if r.id is null then raise exception 'report not found'; end if;

  if action in ('hide', 'suspend') then
    case r.target_type
      when 'post'    then update public.posts set deleted_at = now() where id = r.target_id returning author_id into owner;
      when 'pin'     then update public.pins set resolved_at = now() where id = r.target_id returning author_id into owner;
      when 'event'   then update public.events set status = 'cancelled' where id = r.target_id returning created_by into owner;
      when 'message' then update public.messages set deleted_at = now() where id = r.target_id returning sender_id into owner;
      when 'task'    then
        select poster_id into owner from public.tasks where id = r.target_id;
        update public.tasks set status = 'cancelled', cancelled_at = now() where id = r.target_id and status = 'open';
      when 'org'     then update public.orgs set status = 'suspended' where id = r.target_id returning created_by into owner;
      when 'profile' then
        owner := r.target_id;
        insert into public.profile_flags (user_id, hide_photo, hide_name)
        values (r.target_id, r.reason = 'photo', r.reason = 'name')
        on conflict (user_id) do update set hide_photo = profile_flags.hide_photo or excluded.hide_photo,
          hide_name = profile_flags.hide_name or excluded.hide_name, updated_at = now();
    end case;
  end if;

  if action = 'suspend' and owner is not null then
    perform set_config('rally.bypass', 'on', true);
    update public.profiles set suspended_at = now(), suspended_reason = coalesce(note, r.reason::text) where id = owner;
    delete from public.user_locations where user_id = owner;
  end if;

  update public.reports set status = case when action = 'dismiss' then 'dismissed' else 'actioned' end::public.report_status,
         resolved_at = now()
   where target_type = r.target_type and target_id = r.target_id and status = 'open';
end $$;

create or replace function public.mod_unsuspend(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set suspended_at = null, suspended_reason = null where id = uid;
end $$;

-- new orgs wait here until you approve them
create or replace function public.mod_pending_orgs()
returns setof public.orgs language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select * from public.orgs where status = 'pending' order by created_at;
end $$;

create or replace function public.mod_review_org(o uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare org public.orgs;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.orgs set status = case when approve then 'active' else 'suspended' end::public.org_status where id = o returning * into org;
  if approve then
    insert into public.posts (school_id, author_id, org_id, kind, title, body)
    values (org.school_id, org.created_by, org.id, 'new_org', org.tagline, org.about);
    insert into public.notifications (user_id, kind, title, link)
    values (org.created_by, 'org_approved', org.name || ' is approved and live', '/org/' || org.id);
  end if;
end $$;

-- the protect trigger must let suspension through and keep users from un-suspending themselves
create or replace function public.protect_profile_columns() returns trigger
language plpgsql as $$
begin
  if current_setting('rally.bypass', true) = 'on' then return new; end if;
  if new.id <> old.id or new.school_id <> old.school_id or new.school_email <> old.school_email
     or new.verified <> old.verified or new.verified_at is distinct from old.verified_at
     or new.role <> old.role or new.full_name <> old.full_name
     or new.name_changed_at is distinct from old.name_changed_at
     or new.suspended_at is distinct from old.suspended_at then
    if auth.uid() is not null and auth.role() = 'authenticated' then
      raise exception 'use the dedicated action to change that field';
    end if;
  end if;
  return new;
end $$;

-- posts insert policy: new_org posts come from mod_review_org only
drop policy posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (school_id = public.my_school() and author_id = auth.uid() and kind in ('text', 'news', 'recap')
              and (org_id is null or public.is_org_officer(org_id))
              and (kind <> 'news' or (org_id is not null and exists (select 1 from public.orgs o where o.id = org_id and o.kind = 'official'))));
