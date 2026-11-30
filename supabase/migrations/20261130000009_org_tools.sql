-- Org tools for officers: invites and requests, dues, attendance check-ins, points.

-- ---------- members ----------
create or replace function public.invite_member(o uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if (select school_id from public.profiles where id = uid) is distinct from public.my_school() then raise exception 'not at your school'; end if;
  insert into public.org_members (org_id, user_id, status) values (o, uid, 'invited') on conflict do nothing;
  insert into public.notifications (user_id, kind, title, link)
  values (uid, 'org_invite', 'you''re invited to ' || (select name from public.orgs where id = o), '/org/' || o);
end $$;

create or replace function public.review_request(o uuid, uid uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if approve then
    update public.org_members set status = 'active', joined_at = now() where org_id = o and user_id = uid and status = 'requested';
    insert into public.thread_members (thread_id, user_id)
    select id, uid from public.threads where org_id = o and not officers_only on conflict do nothing;
    insert into public.notifications (user_id, kind, title, link)
    values (uid, 'org_joined', 'you''re in ' || (select name from public.orgs where id = o), '/org/' || o);
  else
    delete from public.org_members where org_id = o and user_id = uid and status = 'requested';
  end if;
end $$;

create or replace function public.remove_member(o uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if public.org_role(o, uid) = 'owner' then raise exception 'owners can''t be removed'; end if;
  delete from public.thread_members where user_id = uid and thread_id in (select id from public.threads where org_id = o);
  delete from public.org_members where org_id = o and user_id = uid;
end $$;

-- officers see requests and invites; everyone sees active members (policy from the first migration)
create or replace function public.org_requests(o uuid)
returns table (user_id uuid, full_name text, avatar_path text, status public.member_status, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return query select m.user_id, p.full_name, p.avatar_path, m.status, m.joined_at
    from public.org_members m join public.profiles p on p.id = m.user_id
   where m.org_id = o and m.status in ('requested', 'invited') order by m.joined_at;
end $$;

-- ---------- dues ----------
create table public.org_dues (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs (id) on delete cascade,
  title        text not null check (char_length(title) between 2 and 60),
  amount_cents integer not null check (amount_cents > 0),
  due_at       date,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create table public.org_dues_payments (
  dues_id   uuid not null references public.org_dues (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  paid_at   timestamptz not null default now(),
  method    text not null default 'marked by officer',
  marked_by uuid references public.profiles (id) on delete set null,
  primary key (dues_id, user_id)
);
alter table public.org_dues enable row level security;
alter table public.org_dues_payments enable row level security;
create policy dues_read on public.org_dues for select to authenticated using (public.org_role(org_id) is not null);
create policy dues_write on public.org_dues for insert to authenticated with check (public.is_org_officer(org_id) and created_by = auth.uid());
create policy dues_delete on public.org_dues for delete to authenticated using (public.is_org_officer(org_id));
-- members see their own payment; officers see everyone's
create policy dues_pay_read on public.org_dues_payments for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.org_dues d where d.id = dues_id and public.is_org_officer(d.org_id)));

create or replace function public.mark_dues(d uuid, uid uuid, paid boolean) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from public.org_dues where id = d;
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if paid then
    insert into public.org_dues_payments (dues_id, user_id, marked_by) values (d, uid, auth.uid()) on conflict do nothing;
  else
    delete from public.org_dues_payments where dues_id = d and user_id = uid;
  end if;
end $$;

-- ---------- attendance ----------
alter table public.events add column checkin_open boolean not null default false;
-- the code lives in its own table that no client can read
create table public.event_checkins (
  event_id uuid primary key references public.events (id) on delete cascade,
  code     text not null,
  opened_at timestamptz not null default now()
);
alter table public.event_checkins enable row level security;

create or replace function public.is_event_host(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events ev where ev.id = e
    and (ev.created_by = auth.uid() or (ev.org_id is not null and public.is_org_officer(ev.org_id))))
$$;

-- the host opens check-in and gets a 4-digit code to show the room
create or replace function public.open_checkin(e uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text := lpad((floor(random() * 10000))::int::text, 4, '0');
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  insert into public.event_checkins (event_id, code) values (e, c)
  on conflict (event_id) do update set opened_at = now() returning code into c;   -- reopening keeps the same code
  update public.events set checkin_open = true, status = 'live' where id = e;
  return c;
end $$;

create or replace function public.close_checkin(e uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  update public.events set checkin_open = false where id = e;
end $$;

create or replace function public.check_in(e uuid, code text) returns void
language plpgsql security definer set search_path = public as $$
declare ev public.events;
begin
  select * into ev from public.events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if not ev.checkin_open then raise exception 'check-in isn''t open'; end if;
  if (select c.code from public.event_checkins c where c.event_id = e) is distinct from trim(check_in.code) then
    raise exception 'that code isn''t right';
  end if;
  insert into public.event_rsvps (event_id, user_id, status, checked_in_at) values (e, auth.uid(), 'going', now())
  on conflict (event_id, user_id) do update set status = 'going', checked_in_at = coalesce(event_rsvps.checked_in_at, now());
end $$;

-- people can't mark themselves checked in by editing their rsvp row
create or replace function public.protect_checkin() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' and new.checked_in_at is distinct from (case when tg_op = 'UPDATE' then old.checked_in_at end) then
    raise exception 'check in with the code';
  end if;
  return new;
end $$;
create trigger protect_checkin before insert or update on public.event_rsvps for each row execute function public.protect_checkin();

-- attendance per event for officers
create or replace function public.org_attendance(o uuid)
returns table (event_id uuid, title text, starts_at timestamptz, going int, checked_in int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return query select e.id, e.title, e.starts_at,
      (select count(*)::int from public.event_rsvps r where r.event_id = e.id and r.status = 'going'),
      (select count(*)::int from public.event_rsvps r where r.event_id = e.id and r.checked_in_at is not null)
    from public.events e where e.org_id = o order by e.starts_at desc limit 50;
end $$;

create or replace function public.event_checked_in(e uuid)
returns table (user_id uuid, full_name text, avatar_path text, checked_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  return query select r.user_id, p.full_name, p.avatar_path, r.checked_in_at
    from public.event_rsvps r join public.profiles p on p.id = r.user_id
   where r.event_id = e and r.checked_in_at is not null order by r.checked_in_at;
end $$;

-- ---------- points (Greek life / standing) ----------
create table public.org_points (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  points     integer not null,
  reason     text not null,
  given_by   uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.org_points enable row level security;
create policy points_read on public.org_points for select to authenticated using (public.org_role(org_id) is not null);
create policy points_write on public.org_points for insert to authenticated
  with check (public.is_org_officer(org_id) and given_by = auth.uid() and public.org_role(org_id, user_id) is not null);

-- ---------- ratings after an event you checked in to ----------
create table public.event_ratings (
  event_id   uuid not null references public.events (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  stars      smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.event_ratings enable row level security;
create policy ratings_own on public.event_ratings for select to authenticated using (user_id = auth.uid()
  or public.is_event_host(event_id));
create or replace function public.can_rate_event(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.event_rsvps r join public.events ev on ev.id = r.event_id
                  where r.event_id = e and r.user_id = auth.uid() and ev.starts_at < now()
                    and (r.checked_in_at is not null or r.status = 'going'))
$$;
create policy ratings_insert on public.event_ratings for insert to authenticated
  with check (user_id = auth.uid() and public.can_rate_event(event_id));

grant select, insert, update, delete on public.org_dues, public.org_dues_payments, public.org_points, public.event_ratings to authenticated;
create or replace view public.org_points_totals with (security_invoker = true) as
  select org_id, user_id, sum(points)::int as points from public.org_points group by org_id, user_id;
grant select on public.org_points_totals to authenticated;

create or replace function public.event_rating_summary(e uuid) returns table (average numeric, ratings int)
language sql stable security definer set search_path = public as $$
  select round(avg(stars), 1), count(*)::int from public.event_ratings where event_id = e
$$;

grant execute on all functions in schema public to authenticated;
revoke execute on function public.system_message(uuid, text, jsonb), public.complete_task_internal(uuid, boolean),
  public.auto_confirm_due_tasks(), public.approve_verification(uuid), public.hook_before_user_created(jsonb) from authenticated;

-- officers change members through set_member / review_request / remove_member only
-- (a direct update could skip the "officers need the check" rule)
drop policy org_members_officer_write on public.org_members;
