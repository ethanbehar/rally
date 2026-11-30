-- Helpers, sign-up rules and the actions the app calls (RPCs).
-- Anything that changes more than one row, or needs a rule the client can't be
-- trusted with, lives here as a security definer function.

-- ---------- helpers ----------
create or replace function public.my_school() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_verified(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select verified from public.profiles where id = uid), false)
$$;

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  )
$$;

create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  )
$$;

create or replace function public.org_role(o uuid, uid uuid default auth.uid()) returns public.member_role
language sql stable security definer set search_path = public as $$
  select role from public.org_members where org_id = o and user_id = uid and status = 'active'
$$;

create or replace function public.is_org_officer(o uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role(o, uid) in ('officer', 'owner'), false)
$$;

create or replace function public.is_thread_member(t uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.thread_members where thread_id = t and user_id = uid)
$$;

create or replace function public.initials_of(n text) returns text
language sql immutable as $$
  select upper(string_agg(left(w, 1), ''))
  from (
    select w from unnest(regexp_split_to_array(trim(n), '\s+')) as w
    where lower(w) not in ('of', 'the', 'and', 'at', 'for', 'a', 'an', '&')
    limit 2
  ) s
$$;

create or replace function public.slugify(t text) returns text
language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(t), '[^a-z0-9]+', '-', 'g'))
$$;

-- ---------- sign-up ----------
-- Supabase "before user created" auth hook: only school emails can sign up.
-- Enable it in the dashboard: Authentication > Hooks > Before User Created > this function.
create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  em text := lower(coalesce(event -> 'user' ->> 'email', ''));
  dom text := split_part(em, '@', 2);
begin
  if dom = '' or not exists (select 1 from public.schools s where dom = any (s.email_domains)) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Rally is for students right now. Use your school email.'));
  end if;
  return '{}'::jsonb;
end $$;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;

-- After a user exists, give them a profile tied to their school.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dom text := lower(split_part(new.email, '@', 2));
  sch uuid;
begin
  select id into sch from public.schools where dom = any (email_domains) limit 1;
  if sch is null then
    raise exception 'not a school email';
  end if;
  insert into public.profiles (id, school_id, school_email)
  values (new.id, sch, lower(new.email))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- profile rules ----------
-- Names: see set_name below. First + last, changeable once every 60 days;
-- changing it removes the verified check until the person scans their ID again.

-- Profile edits that are always safe; name/verification go through dedicated functions.
create or replace function public.protect_profile_columns() returns trigger
language plpgsql as $$
begin
  if current_setting('rally.bypass', true) = 'on' then return new; end if;
  if new.id <> old.id or new.school_id <> old.school_id or new.school_email <> old.school_email
     or new.verified <> old.verified or new.verified_at is distinct from old.verified_at
     or new.role <> old.role or new.full_name <> old.full_name
     or new.name_changed_at is distinct from old.name_changed_at then
    if auth.uid() is not null and auth.role() = 'authenticated' then
      raise exception 'use the dedicated action to change that field';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();


-- ---------- friends ----------
create or replace function public.request_friend(other uuid) returns public.friend_status
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  existing public.friendships;
begin
  if other = me then raise exception 'that is you'; end if;
  if public.is_blocked_between(me, other) then raise exception 'not available'; end if;
  if (select school_id from public.profiles where id = other) is distinct from public.my_school() then
    raise exception 'not at your school';
  end if;
  select * into existing from public.friendships
   where (requester_id = other and addressee_id = me);
  if found then  -- they already asked: accept
    update public.friendships set status = 'accepted', accepted_at = now()
     where requester_id = other and addressee_id = me;
    insert into public.notifications (user_id, kind, title, link)
    values (other, 'friend_accepted', (select full_name from public.profiles where id = me) || ' accepted your request', '/u/' || me);
    return 'accepted';
  end if;
  insert into public.friendships (requester_id, addressee_id) values (me, other)
  on conflict do nothing;
  insert into public.notifications (user_id, kind, title, link)
  values (other, 'friend_request', (select full_name from public.profiles where id = me) || ' sent you a friend request', '/u/' || me);
  return 'pending';
end $$;

create or replace function public.remove_friend(other uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.friendships
   where (requester_id = auth.uid() and addressee_id = other)
      or (requester_id = other and addressee_id = auth.uid());
$$;

create or replace function public.block_user(other uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), other) on conflict do nothing;
  perform public.remove_friend(other);
end $$;

-- ---------- live location ----------
create or replace function public.set_my_location(lat double precision, lng double precision, place text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if (select location_mode from public.profiles where id = auth.uid()) = 'off' then
    delete from public.user_locations where user_id = auth.uid();
    return;
  end if;
  insert into public.user_locations (user_id, lat, lng, place_name, updated_at)
  values (auth.uid(), lat, lng, place, now())
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng,
    place_name = excluded.place_name, updated_at = now();
end $$;

-- ---------- chat ----------
create or replace function public.start_dm(other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  t uuid;
begin
  if public.is_blocked_between(me, other) then raise exception 'not available'; end if;
  if (select school_id from public.profiles where id = other) is distinct from public.my_school() then
    raise exception 'not at your school';
  end if;
  select th.id into t from public.threads th
   where th.kind = 'dm'
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = me)
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = other)
   limit 1;
  if t is not null then return t; end if;
  insert into public.threads (school_id, kind, created_by) values (public.my_school(), 'dm', me) returning id into t;
  insert into public.thread_members (thread_id, user_id) values (t, me), (t, other);
  return t;
end $$;

create or replace function public.create_group(title text, member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  t uuid;
  m uuid;
begin
  foreach m in array member_ids loop
    if not public.are_friends(me, m) then raise exception 'groups are friends only'; end if;
  end loop;
  insert into public.threads (school_id, kind, name, created_by) values (public.my_school(), 'group', title, me) returning id into t;
  insert into public.thread_members (thread_id, user_id) select t, x from unnest(array_append(member_ids, me)) x on conflict do nothing;
  return t;
end $$;

create or replace function public.system_message(t uuid, body text, meta jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.messages (thread_id, sender_id, kind, body, meta) values (t, null, 'system', body, meta);
$$;
revoke execute on function public.system_message(uuid, text, jsonb) from authenticated, anon, public;

create or replace function public.touch_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.threads set last_message_at = new.created_at where id = new.thread_id;
  return new;
end $$;
create trigger messages_touch after insert on public.messages for each row execute function public.touch_thread();

create or replace function public.mark_read(t uuid) returns void
language sql security definer set search_path = public as $$
  update public.thread_members set last_read_at = now() where thread_id = t and user_id = auth.uid();
$$;

-- ---------- orgs ----------
-- Starting or running an org needs the verified check.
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
  while exists (select 1 from public.orgs where school_id = public.my_school() and slug = s) loop
    i := i + 1; s := base || '-' || i;
  end loop;
  insert into public.orgs (school_id, name, slug, initials, tagline, category, kind, join_policy, listed, logo_path, created_by,
                           status)
  values (public.my_school(), trim(org_name), s, public.initials_of(org_name), org_tagline, org_category, org_kind, org_join,
          org_listed, org_logo, me, (case when org_listed then 'pending' else 'active' end)::public.org_status)
  returning id into o;
  insert into public.org_members (org_id, user_id, role, title) values (o, me, 'owner', my_title);
  -- every org gets a general channel and an officers channel
  insert into public.threads (school_id, kind, name, org_id, created_by) values (public.my_school(), 'org_channel', 'general', o, me);
  insert into public.threads (school_id, kind, name, org_id, officers_only, created_by) values (public.my_school(), 'org_channel', 'officers', o, true, me);
  insert into public.thread_members (thread_id, user_id) select id, me from public.threads where org_id = o;
  return o;
end $$;

create or replace function public.join_org(o uuid) returns public.member_status
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  pol public.join_policy;
  st public.member_status;
begin
  select join_policy into pol from public.orgs where id = o and school_id = public.my_school() and status <> 'suspended';
  if pol is null then raise exception 'org not found'; end if;
  if pol = 'invite' and not exists (select 1 from public.org_members where org_id = o and user_id = me and status = 'invited') then
    raise exception 'invite only';
  end if;
  st := case when pol = 'request' then 'requested'::public.member_status else 'active'::public.member_status end;
  insert into public.org_members (org_id, user_id, status) values (o, me, st)
  on conflict (org_id, user_id) do update set status = case when org_members.status = 'invited' then 'active' else excluded.status end
  returning status into st;
  if st = 'active' then
    insert into public.thread_members (thread_id, user_id)
    select id, me from public.threads where org_id = o and not officers_only
    on conflict do nothing;
  end if;
  return st;
end $$;

create or replace function public.leave_org(o uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.org_role(o) = 'owner' and (select count(*) from public.org_members where org_id = o and role = 'owner') = 1 then
    raise exception 'hand off ownership before leaving';
  end if;
  delete from public.thread_members where user_id = auth.uid() and thread_id in (select id from public.threads where org_id = o);
  delete from public.org_members where org_id = o and user_id = auth.uid();
end $$;

create or replace function public.set_member(o uuid, uid uuid, new_role public.member_role, new_status public.member_status default 'active', new_title text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if new_role in ('officer', 'owner') and not public.is_verified(uid) then
    raise exception 'officers need the verified check';
  end if;
  if new_role = 'owner' and public.org_role(o) <> 'owner' then raise exception 'only owners can add owners'; end if;
  update public.org_members set role = new_role, status = new_status, title = coalesce(new_title, title)
   where org_id = o and user_id = uid;
  insert into public.thread_members (thread_id, user_id)
  select id, uid from public.threads
   where org_id = o and new_status = 'active' and (not officers_only or new_role in ('officer', 'owner'))
  on conflict do nothing;
  if new_role = 'member' then
    delete from public.thread_members where user_id = uid and thread_id in (select id from public.threads where org_id = o and officers_only);
  end if;
end $$;

-- ---------- events ----------
create or replace function public.rsvp(e uuid, st public.rsvp_status) returns void
language plpgsql security definer set search_path = public as $$
declare
  ev public.events;
  going_n int;
begin
  select * into ev from public.events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if st = 'going' and ev.capacity is not null then
    select count(*) into going_n from public.event_rsvps where event_id = e and status = 'going' and user_id <> auth.uid();
    if going_n >= ev.capacity then raise exception 'this one is full'; end if;
  end if;
  if st = 'going' and ev.signups_close_at is not null and ev.signups_close_at < now() then
    raise exception 'sign-ups are closed';
  end if;
  insert into public.event_rsvps (event_id, user_id, status) values (e, auth.uid(), st)
  on conflict (event_id, user_id) do update set status = excluded.status, updated_at = now();
end $$;

-- ---------- tasks ----------
-- Step lists, shared with the app (app/lib/taskFlow.ts mirrors these).
create or replace function public.task_steps(k public.task_kind) returns text[]
language sql immutable as $$
  select case k when 'pickup' then array['claimed', 'picked up', 'on the way', 'delivered']
                else array['claimed', 'started', 'finished'] end
$$;

create or replace function public.claim_task(t uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  tk public.tasks;
  th uuid;
  poster_name text;
begin
  select * into tk from public.tasks where id = t for update;
  if tk.id is null or tk.school_id <> public.my_school() then raise exception 'task not found'; end if;
  if tk.status <> 'open' then raise exception 'someone already claimed this'; end if;
  if tk.poster_id = me then raise exception 'that is your task'; end if;
  if public.is_blocked_between(me, tk.poster_id) then raise exception 'not available'; end if;
  if exists (select 1 from public.tasks where claimer_id = me and status in ('claimed', 'proof')) then
    raise exception 'finish your current task first';
  end if;
  insert into public.threads (school_id, kind, name, task_id, created_by)
  values (tk.school_id, 'task', tk.title, tk.id, me) returning id into th;
  insert into public.thread_members (thread_id, user_id) values (th, me), (th, tk.poster_id);
  update public.tasks set status = 'claimed', step = 0, claimer_id = me, claimed_at = now(), thread_id = th where id = t;
  select split_part(full_name, ' ', 1) into poster_name from public.profiles where id = tk.poster_id;
  perform public.system_message(th, (select split_part(full_name, ' ', 1) from public.profiles where id = me) || ' claimed this · $' || (tk.pay_cents / 100.0)::numeric(10,2) || ' is held',
                                jsonb_build_object('event', 'claimed'));
  insert into public.notifications (user_id, kind, title, body, link)
  values (tk.poster_id, 'task_claimed', (select full_name from public.profiles where id = me) || ' claimed your task', tk.title, '/task/' || tk.id);
  return th;
end $$;

-- Claimer moves to the next step. Reaching the last step asks for a proof photo.
create or replace function public.advance_task(t uuid) returns public.tasks
language plpgsql security definer set search_path = public as $$
declare
  tk public.tasks;
  steps text[];
  nxt int;
  who text;
begin
  select * into tk from public.tasks where id = t for update;
  if tk.claimer_id is distinct from auth.uid() then raise exception 'not your task'; end if;
  if tk.status <> 'claimed' then raise exception 'nothing to advance'; end if;
  steps := public.task_steps(tk.kind);
  nxt := tk.step + 1;
  select split_part(full_name, ' ', 1) into who from public.profiles where id = auth.uid();
  if nxt >= array_length(steps, 1) - 1 then
    update public.tasks set step = array_length(steps, 1) - 1, status = 'proof' where id = t returning * into tk;
  else
    update public.tasks set step = nxt where id = t returning * into tk;
  end if;
  perform public.system_message(tk.thread_id, who || ' · ' || steps[tk.step + 1], jsonb_build_object('event', 'step', 'step', tk.step));
  return tk;
end $$;

create or replace function public.submit_task_proof(t uuid, photo_path text) returns public.tasks
language plpgsql security definer set search_path = public as $$
declare
  tk public.tasks;
begin
  select * into tk from public.tasks where id = t for update;
  if tk.claimer_id is distinct from auth.uid() then raise exception 'not your task'; end if;
  if tk.status <> 'proof' then raise exception 'not ready for a photo'; end if;
  if coalesce(photo_path, '') = '' then raise exception 'add a photo first'; end if;
  update public.tasks set proof_path = photo_path, status = 'review', submitted_at = now(),
         auto_confirm_at = now() + interval '2 hours'
   where id = t returning * into tk;
  insert into public.messages (thread_id, sender_id, kind, image_path, meta)
  values (tk.thread_id, auth.uid(), 'photo', photo_path, jsonb_build_object('proof', true));
  perform public.system_message(tk.thread_id, 'sent for review · auto-confirms in 2 hrs', jsonb_build_object('event', 'review'));
  insert into public.notifications (user_id, kind, title, link)
  values (tk.poster_id, 'task_review', 'your task is done · check the photo and confirm', '/task/' || tk.id);
  return tk;
end $$;

-- Internal: complete a task and credit the claimer. Called by confirm_task and the auto-confirm job.
create or replace function public.complete_task_internal(t uuid, auto boolean) returns public.tasks
language plpgsql security definer set search_path = public as $$
declare
  tk public.tasks;
begin
  update public.tasks set status = 'completed', completed_at = now()
   where id = t and status = 'review' returning * into tk;
  if tk.id is null then raise exception 'not waiting on a confirm'; end if;
  insert into public.ledger_entries (user_id, amount_cents, kind, task_id, note)
  values (tk.claimer_id, tk.pay_cents, 'task_earning', tk.id, tk.title),
         (tk.poster_id, -tk.pay_cents, 'task_charge', tk.id, tk.title);
  perform public.system_message(tk.thread_id,
    case when auto then 'auto-confirmed' else 'confirmed' end || ' · +$' || (tk.pay_cents / 100.0)::numeric(10,2),
    jsonb_build_object('event', 'paid', 'money', true));
  insert into public.notifications (user_id, kind, title, link)
  values (tk.claimer_id, 'task_paid', '+$' || (tk.pay_cents / 100.0)::numeric(10,2) || ' added to your balance', '/task/' || tk.id);
  return tk;
end $$;
revoke execute on function public.complete_task_internal(uuid, boolean) from authenticated, anon, public;

create or replace function public.confirm_task(t uuid) returns public.tasks
language plpgsql security definer set search_path = public as $$
begin
  if (select poster_id from public.tasks where id = t) is distinct from auth.uid() then raise exception 'not your task'; end if;
  return public.complete_task_internal(t, false);
end $$;

-- Run every few minutes (pg_cron or the scheduled edge function).
create or replace function public.auto_confirm_due_tasks() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  for r in select id from public.tasks where status = 'review' and auto_confirm_at <= now() loop
    perform public.complete_task_internal(r.id, true);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.auto_confirm_due_tasks() from authenticated, anon, public;

create or replace function public.dispute_task(t uuid, why text) returns void
language plpgsql security definer set search_path = public as $$
declare tk public.tasks;
begin
  select * into tk from public.tasks where id = t for update;
  if auth.uid() not in (tk.poster_id, tk.claimer_id) then raise exception 'not your task'; end if;
  if tk.status not in ('claimed', 'proof', 'review') then raise exception 'can''t dispute now'; end if;
  update public.tasks set status = 'disputed', auto_confirm_at = null where id = t;
  insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values (auth.uid(), 'task', t, 'other', why) on conflict do nothing;
  perform public.system_message(tk.thread_id, 'a mod is looking at this · money stays held', jsonb_build_object('event', 'disputed'));
end $$;

create or replace function public.cancel_task(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare tk public.tasks;
begin
  select * into tk from public.tasks where id = t for update;
  if tk.poster_id = auth.uid() and tk.status = 'open' then
    update public.tasks set status = 'cancelled', cancelled_at = now() where id = t;
  elsif tk.claimer_id = auth.uid() and tk.status in ('claimed', 'proof') then
    -- claimer backs out: task goes back on the board
    update public.tasks set status = 'open', claimer_id = null, claimed_at = null, step = 0 where id = t;
    perform public.system_message(tk.thread_id, 'they backed out · your task is open again', jsonb_build_object('event', 'unclaimed'));
  else
    raise exception 'can''t cancel now';
  end if;
end $$;

create or replace function public.rate_task(t uuid, again boolean, tag_list text[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare tk public.tasks; other uuid;
begin
  select * into tk from public.tasks where id = t;
  if tk.status <> 'completed' then raise exception 'not finished'; end if;
  if auth.uid() = tk.poster_id then other := tk.claimer_id;
  elsif auth.uid() = tk.claimer_id then other := tk.poster_id;
  else raise exception 'not your task'; end if;
  insert into public.task_ratings (task_id, rater_id, ratee_id, would_again, tags)
  values (t, auth.uid(), other, again, coalesce(tag_list, '{}'))
  on conflict (task_id, rater_id) do update set would_again = excluded.would_again, tags = excluded.tags;
end $$;

-- ---------- money ----------
create or replace view public.my_balance with (security_invoker = true) as
  select coalesce(sum(amount_cents) filter (where kind in ('task_earning', 'payout', 'adjustment')), 0)::int as balance_cents
  from public.ledger_entries where user_id = auth.uid();

-- Cashing out needs the check. The payments function moves the money with Stripe and
-- then marks the payout paid; this records the request and debits the balance.
create or replace function public.request_payout(amount_cents int, instant boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  bal int;
  fee int := case when instant then greatest(25, round(amount_cents * 0.015)::int) else 0 end;
  p uuid;
begin
  if not public.is_verified() then raise exception 'verification required: cashing out needs the check'; end if;
  if amount_cents < 500 then raise exception 'the minimum is $5'; end if;
  select coalesce(sum(l.amount_cents) filter (where l.kind in ('task_earning', 'payout', 'adjustment')), 0)
    into bal from public.ledger_entries l where l.user_id = auth.uid();
  if amount_cents > bal then raise exception 'that''s more than you have'; end if;
  insert into public.payouts (user_id, amount_cents, fee_cents, instant) values (auth.uid(), amount_cents, fee, instant) returning id into p;
  insert into public.ledger_entries (user_id, amount_cents, kind, note) values (auth.uid(), -amount_cents, 'payout', 'cash out ' || p);
  return p;
end $$;

-- ---------- pins ----------
create or replace function public.drop_pin(k public.pin_kind, text_body text, plat double precision, plng double precision,
                                           place text default null, minutes int default null, photo text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare p uuid;
begin
  if text_body ~* '\m(ride|rides|driving|pick me up|airport|uber|lyft|carpool)\M' then
    raise exception 'ride posts aren''t allowed on rally';
  end if;
  insert into public.pins (school_id, author_id, kind, body, lat, lng, location_name, image_path, expires_at)
  values (public.my_school(), auth.uid(), k, trim(text_body), plat, plng, place, photo,
          case when k in ('lost', 'found') then null
               else now() + make_interval(mins => coalesce(minutes, case k when 'food' then 60 when 'alert' then 180 else 120 end)) end)
  returning id into p;
  return p;
end $$;

-- ---------- reports ----------
-- Enough reports about someone's photo or name hide it until they verify.
create or replace function public.report(tt public.target_type, tid uuid, why public.report_reason, more text default null) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values (auth.uid(), tt, tid, why, more)
  on conflict (reporter_id, target_type, target_id) do update set reason = excluded.reason, details = excluded.details;
  if tt = 'profile' and why in ('photo', 'name') then
    select count(distinct reporter_id) into n from public.reports
     where target_type = 'profile' and target_id = tid and reason = why and status = 'open';
    if n >= 3 then
      insert into public.profile_flags (user_id, hide_photo, hide_name)
      values (tid, why = 'photo', why = 'name')
      on conflict (user_id) do update set
        hide_photo = profile_flags.hide_photo or excluded.hide_photo,
        hide_name = profile_flags.hide_name or excluded.hide_name,
        updated_at = now();
    end if;
  end if;
end $$;

-- ---------- verification (approval runs in the verify edge function with the service key) ----------
create or replace function public.approve_verification(v uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  update public.verifications set status = 'approved', reviewed_at = now(), id_image_path = null, selfie_path = null
   where id = v returning user_id into uid;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set verified = true, verified_at = now() where id = uid;
  delete from public.profile_flags where user_id = uid;
end $$;
revoke execute on function public.approve_verification(uuid) from authenticated, anon, public;

-- ---------- names ----------
create or replace function public.set_name(new_name text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  p public.profiles;
  n text := regexp_replace(trim(new_name), '\s+', ' ', 'g');
  first_time boolean;
begin
  select * into p from public.profiles where id = auth.uid() for update;
  if p.id is null then raise exception 'no profile'; end if;
  if n = p.full_name then return p; end if;
  if array_length(regexp_split_to_array(n, ' '), 1) < 2 then raise exception 'add a first and last name'; end if;
  if char_length(n) > 40 then raise exception 'name is too long'; end if;
  first_time := p.full_name = '';
  if not first_time and p.name_changed_at is not null and p.name_changed_at > now() - interval '60 days' then
    raise exception 'you can change your name again in % days',
      ceil(extract(epoch from (p.name_changed_at + interval '60 days' - now())) / 86400)::int;
  end if;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set
    full_name = n,
    name_changed_at = case when first_time then null else now() end,
    verified = case when first_time then verified else false end,
    verified_at = case when first_time then verified_at else null end
  where id = p.id returning * into p;
  perform set_config('rally.bypass', 'off', true);
  return p;
end $$;

-- ---------- account deletion (App Store requires in-app deletion) ----------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.tasks where (claimer_id = auth.uid() or poster_id = auth.uid()) and status in ('claimed', 'proof', 'review', 'disputed')) then
    raise exception 'finish or cancel your active tasks first';
  end if;
  delete from auth.users where id = auth.uid();   -- cascades to profile and everything owned
end $$;
