-- Money and reminders that were missing.
-- 1. When a member says "i sent it" or "i'll pay in person", the club's money officers hear about it (it used to sit
--    silently on the manage page). The club picks which officers those are; until it does, every officer is.
-- 2. Dues remind people: when they're posted, three days before they're due, and when an officer taps "remind".
-- 3. An hour before something you said you're going to, a reminder.
-- 4. "maya is going to x": when a friend says they're going, at most one of these a day.

alter table public.org_members add column if not exists handles_money boolean not null default false;

create or replace function public.org_money_officers(o uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from org_members where org_id = o and status = 'active' and role <> 'member' and handles_money)
    then array(select user_id from org_members where org_id = o and status = 'active' and role <> 'member' and handles_money)
    else array(select user_id from org_members where org_id = o and status = 'active' and role <> 'member') end
$$;
revoke execute on function public.org_money_officers(uuid) from anon, public;

-- which officers are picked (empty: nobody picked, so all of them get the alerts)
create or replace function public.money_officers(o uuid) returns uuid[]
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return array(select user_id from org_members where org_id = o and status = 'active' and role <> 'member' and handles_money);
end $$;

create or replace function public.set_money_officers(o uuid, ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  update org_members set handles_money = (user_id = any (coalesce(ids, '{}')) and role <> 'member') where org_id = o;
end $$;
revoke execute on function public.money_officers(uuid), public.set_money_officers(uuid, uuid[]) from anon, public;
grant execute on function public.money_officers(uuid), public.set_money_officers(uuid, uuid[]) to authenticated;

create or replace function public.org_charge_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; what text; amt text; u uuid;
begin
  if new.status not in ('claimed', 'pending') then return new; end if;
  select split_part(full_name, ' ', 1) into who from profiles where id = new.user_id;
  select coalesce((select title from org_dues where id = new.dues_id), (select title from events where id = new.event_id), 'a payment') into what;
  amt := '$' || trim(to_char(new.amount_cents / 100.0, 'FM999990.00'));
  foreach u in array public.org_money_officers(new.org_id) loop
    perform public.notify(u, 'dues',
      case when new.status = 'claimed' then coalesce(who, 'someone') || ' says they paid ' || amt else coalesce(who, 'someone') || ' will pay ' || amt || ' in person' end,
      '/org/manage/' || new.org_id,
      what || case when new.status = 'claimed' then ' · check it came through, then confirm' else ' · mark it when they hand it over' end);
  end loop;
  return new;
end $$;
drop trigger if exists org_charge_alert on public.org_charges;
create trigger org_charge_alert after insert on public.org_charges for each row execute function public.org_charge_alert();

-- ---------- dues reminders ----------
alter table public.org_dues add column if not exists reminded_at timestamptz;       -- last time an officer tapped "remind"
alter table public.org_dues add column if not exists auto_reminded_at timestamptz;  -- the three-days-before one

-- everyone who still owes: a member, not marked paid, and no payment under way
create or replace function public.dues_owing(d uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.user_id from org_dues x join org_members m on m.org_id = x.org_id and m.status = 'active'
   where x.id = d
     and not exists (select 1 from org_dues_payments p where p.dues_id = d and p.user_id = m.user_id)
     and not exists (select 1 from org_charges c where c.dues_id = d and c.user_id = m.user_id)
$$;
revoke execute on function public.dues_owing(uuid) from anon, public, authenticated;

create or replace function public.dues_notify(d uuid, t text) returns int
language plpgsql security definer set search_path = public as $$
declare x org_dues; nm text; u uuid; n int := 0;
begin
  select * into x from org_dues where id = d; if x.id is null then return 0; end if;
  select name into nm from orgs where id = x.org_id;
  for u in select public.dues_owing(d) loop
    perform public.notify(u, 'dues', replace(t, '{club}', nm), '/money',
      '$' || trim(to_char(x.amount_cents / 100.0, 'FM999990.00')) || ' · ' || x.title || case when x.due_at is not null then ' · due ' || lower(to_char(x.due_at, 'Mon FMDD')) else '' end);
    if u is distinct from auth.uid() then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke execute on function public.dues_notify(uuid, text) from anon, public, authenticated;

create or replace function public.dues_posted() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.dues_notify(new.id, '{club} posted dues'); return new; end $$;
drop trigger if exists dues_posted on public.org_dues;
create trigger dues_posted after insert on public.org_dues for each row execute function public.dues_posted();

-- an officer's "remind" button: once a day per dues, and it says how many people it went to
create or replace function public.dues_remind(d uuid) returns int
language plpgsql security definer set search_path = public as $$
declare x org_dues; n int;
begin
  select * into x from org_dues where id = d;
  if x.id is null or not public.is_org_officer(x.org_id) then raise exception 'officers only'; end if;
  if x.reminded_at > now() - interval '20 hours' then raise exception 'you already reminded everyone today'; end if;
  n := public.dues_notify(d, 'reminder: {club} dues');
  update org_dues set reminded_at = now() where id = d;
  return n;
end $$;
revoke execute on function public.dues_remind(uuid) from anon, public;
grant execute on function public.dues_remind(uuid) to authenticated;

create or replace function public.dues_tick() returns void
language plpgsql security definer set search_path = public as $$
declare x record;
begin
  for x in select id from org_dues where due_at is not null and due_at between current_date and current_date + 3 and auto_reminded_at is null and created_at < now() - interval '2 days' loop
    perform public.dues_notify(x.id, '{club} dues are due soon');
    update org_dues set auto_reminded_at = now() where id = x.id;
  end loop;
end $$;
revoke execute on function public.dues_tick() from anon, public, authenticated;

-- ---------- an hour before ----------
alter table public.event_rsvps add column if not exists reminded_at timestamptz;

create or replace function public.events_remind() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select rs.event_id, rs.user_id, e.title, e.location_name, e.starts_at
      from event_rsvps rs join events e on e.id = rs.event_id
     where rs.status = 'going' and rs.reminded_at is null and e.status = 'scheduled'
       and e.starts_at between now() + interval '40 minutes' and now() + interval '70 minutes'
       and rs.created_at < e.starts_at - interval '2 hours'      -- said yes just now: they know
  loop
    perform public.notify(r.user_id, 'remind', r.title || ' starts at ' || lower(to_char(r.starts_at at time zone 'America/New_York', 'FMHH12:MI am')),
      '/event/' || r.event_id, coalesce(r.location_name, 'about an hour from now'));
    update event_rsvps set reminded_at = now() where event_id = r.event_id and user_id = r.user_id;
  end loop;
end $$;
revoke execute on function public.events_remind() from anon, public, authenticated;

-- ---------- a friend is going ----------
create or replace function public.friend_going_nudge() returns trigger
language plpgsql security definer set search_path = public as $$
declare e events; who text; f uuid;
begin
  if new.status <> 'going' or (tg_op = 'UPDATE' and old.status = 'going') then return new; end if;
  select * into e from events where id = new.event_id;
  if e.id is null or e.visibility <> 'campus' or e.status <> 'scheduled' or e.starts_at < now() or e.starts_at > now() + interval '7 days' then return new; end if;
  select split_part(full_name, ' ', 1) into who from profiles where id = new.user_id;
  for f in
    select case when fr.requester_id = new.user_id then fr.addressee_id else fr.requester_id end
      from friendships fr where fr.status = 'accepted' and new.user_id in (fr.requester_id, fr.addressee_id)
  loop
    continue when exists (select 1 from event_rsvps x where x.event_id = new.event_id and x.user_id = f);
    continue when exists (select 1 from notifications n where n.user_id = f and n.kind = 'going' and n.created_at > now() - interval '20 hours');
    continue when not exists (select 1 from profiles p where p.id = f and p.school_id = e.school_id);
    continue when public.is_blocked_between(f, new.user_id);
    perform public.notify(f, 'going', who || ' is going to ' || e.title, '/event/' || e.id,
      lower(to_char(e.starts_at at time zone 'America/New_York', 'Dy FMHH12:MI am')) || coalesce(' · ' || e.location_name, ''));
  end loop;
  return new;
end $$;
drop trigger if exists friend_going_nudge on public.event_rsvps;
create trigger friend_going_nudge after insert or update of status on public.event_rsvps for each row execute function public.friend_going_nudge();

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-events-remind', '*/10 * * * *', 'select public.events_remind()');
    perform cron.schedule('rally-dues-tick', '0 15 * * *', 'select public.dues_tick()');   -- 10 am new york
  end if;
end $$;
