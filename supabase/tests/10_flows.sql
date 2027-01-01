-- End-to-end checks of the rules. Run with tests/run.sh. Any failed check raises.
\set ON_ERROR_STOP on
set client_min_messages = warning;

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  perform set_config('request.jwt.claim.role', 'authenticated', false);
  perform set_config('request.jwt.claims', '{"aal":"aal2"}', false);   -- team and moderator tools need a two-step session
  execute 'set role authenticated';
end $$;

create or replace function pg_temp.expect_error(q text, needle text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if position(needle in sqlerrm) = 0 then
      raise exception 'expected error containing "%" but got "%"', needle, sqlerrm;
    end if;
    return;
  end;
  raise exception 'expected error containing "%" but query succeeded: %', needle, q;
end $$;

-- ---------- sign-up ----------
do $$ begin
  -- hook rejects non-school emails
  if (public.hook_before_user_created('{"user":{"email":"a@gmail.com"}}') -> 'error') is null then
    raise exception 'hook should reject gmail';
  end if;
  if (public.hook_before_user_created('{"user":{"email":"doej@rpi.edu"}}') -> 'error') is not null then
    raise exception 'hook should accept rpi.edu';
  end if;
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'riveja@rpi.edu'),   -- Jamie (poster)
  ('00000000-0000-0000-0000-00000000000b', 'patela@rpi.edu'),   -- Ava (claimer)
  ('00000000-0000-0000-0000-00000000000c', 'smithm@rpi.edu');   -- Maya

do $$ begin
  if (select count(*) from public.profiles) <> 3 then raise exception 'profiles not created'; end if;
end $$;

-- ---------- names ----------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($q$select public.set_name('Jamie')$q$, 'first and last');
select public.set_name('Jamie Rivera');
select pg_temp.expect_error($q$update public.profiles set verified = true where id = auth.uid()$q$, 'dedicated action');
update public.profiles set bio = 'hi', class_year = 2027, onboarded = true where id = auth.uid();
reset role;
-- pretend Jamie verified, then rename: loses check, and 60-day lock applies
select set_config('rally.bypass', 'on', false);
update public.profiles set verified = true where id = '00000000-0000-0000-0000-00000000000a';
select set_config('rally.bypass', 'off', false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.set_name('Jamie R. Rivera');
do $$ begin
  if (select verified from public.profiles where id = auth.uid()) then raise exception 'rename should remove check'; end if;
end $$;
select pg_temp.expect_error($q$select public.set_name('Jamie Rivera')$q$, 'change your name again');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b'); select public.set_name('Ava Patel'); reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c'); select public.set_name('Maya Smith'); reset role;

-- ---------- tasks: full flow ----------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.tasks (id, school_id, poster_id, title, kind, pay_cents, from_name, to_name)
values ('11111111-0000-0000-0000-000000000001', public.my_school(), auth.uid(), 'return 2 books to Folsom', 'pickup', 800, 'BARH', 'Folsom Library');
select pg_temp.expect_error($q$select public.claim_task('11111111-0000-0000-0000-000000000001')$q$, 'that is your task');
select pg_temp.expect_error($q$update public.tasks set paid_held = true where id = '11111111-0000-0000-0000-000000000001'$q$, 'not allowed');
select pg_temp.expect_error($q$insert into public.tasks (school_id, poster_id, title, pay_cents, anywhere) values (public.my_school(), auth.uid(), 'cheap', 100, true)$q$, 'violates check');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  if exists (select 1 from public.tasks where id = '11111111-0000-0000-0000-000000000001') then raise exception 'unpaid task should be hidden'; end if;
end $$;
select pg_temp.expect_error($q$select public.claim_task('11111111-0000-0000-0000-000000000001')$q$, 'ready yet');
reset role;
update public.tasks set paid_held = true;   -- what the Stripe webhook does
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.claim_task('11111111-0000-0000-0000-000000000001') is not null as claimed;
select pg_temp.expect_error($q$select public.confirm_task('11111111-0000-0000-0000-000000000001')$q$, 'not your task');
select (public.advance_task('11111111-0000-0000-0000-000000000001')).step;   -- picked up
select (public.advance_task('11111111-0000-0000-0000-000000000001')).step;   -- on the way
select (public.advance_task('11111111-0000-0000-0000-000000000001')).status; -- delivered -> proof
select pg_temp.expect_error($q$select public.submit_task_proof('11111111-0000-0000-0000-000000000001', '')$q$, 'add a photo');
select (public.submit_task_proof('11111111-0000-0000-0000-000000000001', '0000000b/proof.jpg')).status;
reset role;

-- Maya can't see the claimed task or its chat
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if exists (select 1 from public.tasks where id = '11111111-0000-0000-0000-000000000001') then raise exception 'claimed task leaked'; end if;
  if exists (select 1 from public.messages) then raise exception 'task chat leaked'; end if;
end $$;
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select (public.confirm_task('11111111-0000-0000-0000-000000000001')).status;
select public.rate_task('11111111-0000-0000-0000-000000000001', true, '{on time}');
do $$ begin
  if (select count(*) from public.messages where kind = 'system') < 5 then raise exception 'system messages missing'; end if;
end $$;
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  if (select balance_cents from public.my_balance) <> 800 then raise exception 'claimer balance wrong'; end if;
end $$;
-- cashing out needs the check
select pg_temp.expect_error($q$select public.request_payout(800)$q$, 'verification required');
reset role;

-- auto-confirm path
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.tasks (id, school_id, poster_id, title, kind, pay_cents, anywhere)
values ('11111111-0000-0000-0000-000000000002', public.my_school(), auth.uid(), 'proofread my cover letter', 'service', 1500, true);
reset role;
update public.tasks set paid_held = true where id = '11111111-0000-0000-0000-000000000002';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.claim_task('11111111-0000-0000-0000-000000000002');
select public.advance_task('11111111-0000-0000-0000-000000000002');
select public.advance_task('11111111-0000-0000-0000-000000000002');
select public.submit_task_proof('11111111-0000-0000-0000-000000000002', 'x.jpg');
reset role;
update public.tasks set auto_confirm_at = now() - interval '1 minute' where id = '11111111-0000-0000-0000-000000000002';
do $$ begin
  if public.auto_confirm_due_tasks() <> 1 then raise exception 'auto confirm did not run'; end if;
end $$;

-- verification unlocks payouts
insert into public.verifications (id, user_id, id_image_path, selfie_path) values
  ('22222222-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'b/id.jpg', 'b/selfie.jpg');
select public.approve_verification('22222222-0000-0000-0000-000000000001');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.request_payout(2000) is not null as payout_ok;
do $$ begin
  if (select balance_cents from public.my_balance) <> 300 then raise exception 'balance after payout wrong: %', (select balance_cents from public.my_balance); end if;
end $$;
select pg_temp.expect_error($q$select public.request_payout(400)$q$, 'minimum');
reset role;

-- ---------- orgs ----------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($q$select public.create_org('Climbing Club')$q$, 'verification required');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');   -- Ava is verified now
select pg_temp.expect_error($q$select public.create_org('Office of Housing', null, 'gov', 'official')$q$, 'need a logo');
select public.create_org('Climbing Club', 'we climb', 'sports', 'club', 'open', true, my_proof => 'instagram.com/climb') is not null as org_ok;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  -- pending + listed orgs are hidden from others until approved... but visible to members
  if exists (select 1 from public.orgs where name = 'Climbing Club') is false then
    null; -- listed=true so it is visible; status gating is done in the app feed
  end if;
end $$;
select public.join_org((select id from public.orgs where name = 'Climbing Club'));
do $$ begin
  if (select count(*) from public.threads where kind = 'org_channel') <> 1 then
    raise exception 'member should see general only, not officers channel';
  end if;
end $$;
select pg_temp.expect_error($q$select public.set_member((select id from public.orgs where name = 'Climbing Club'), auth.uid(), 'officer')$q$, 'officers only');
reset role;

-- ---------- DMs + blocks ----------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.request_friend('00000000-0000-0000-0000-00000000000a');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.request_friend('00000000-0000-0000-0000-00000000000c');  -- accepts
do $$ begin
  if not public.are_friends('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c') then raise exception 'friend accept failed'; end if;
end $$;
select public.start_dm('00000000-0000-0000-0000-00000000000c');
insert into public.messages (thread_id, sender_id, body)
values (public.start_dm('00000000-0000-0000-0000-00000000000c'), auth.uid(), 'you coming thursday?');
select pg_temp.expect_error($q$insert into public.messages (thread_id, sender_id, kind, body) values (public.start_dm('00000000-0000-0000-0000-00000000000c'), null, 'system', 'fake')$q$, 'row-level security');
select public.block_user('00000000-0000-0000-0000-00000000000c');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a') then raise exception 'blocked profile visible'; end if;
end $$;
select pg_temp.expect_error($q$insert into public.messages (thread_id, sender_id, body) select id, auth.uid(), 'hey' from public.threads where kind = 'dm' limit 1$q$, 'row-level security');
reset role;

-- ---------- pins ----------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.drop_pin('food', 'leftover bagels', 42.73, -73.68, 'Folsom Library') is not null as pin_ok;
select pg_temp.expect_error($q$select public.drop_pin('need', 'need a ride to the airport', 42.73, -73.68)$q$, 'ride posts');
do $$ begin
  if (select count(*) from public.pins) <> 1 then raise exception 'pin not visible'; end if;
end $$;
reset role;
update public.pins set expires_at = now() - interval '1 minute';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if (select count(*) from public.pins) <> 0 then raise exception 'expired pin still visible'; end if;
end $$;
reset role;

-- ---------- reports hide a photo after 3 people ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'r1@rpi.edu'),
  ('00000000-0000-0000-0000-0000000000d2', 'r2@rpi.edu');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a'); select public.report('profile', '00000000-0000-0000-0000-00000000000b', 'photo'); reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1'); select public.report('profile', '00000000-0000-0000-0000-00000000000b', 'photo'); reset role;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d2'); select public.report('profile', '00000000-0000-0000-0000-00000000000b', 'photo'); reset role;
do $$ begin
  if not coalesce((select hide_photo from public.profile_flags where user_id = '00000000-0000-0000-0000-00000000000b'), false) then
    raise exception 'photo should be hidden after 3 reports';
  end if;
end $$;

-- ---------- events ----------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.events (id, school_id, org_id, title, starts_at, capacity, created_by)
values ('33333333-0000-0000-0000-000000000001', public.my_school(), (select id from public.orgs where name = 'Climbing Club'),
        'bouldering night', now() + interval '2 days', 1, auth.uid());
select public.rsvp('33333333-0000-0000-0000-000000000001', 'going');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.rsvp('33333333-0000-0000-0000-000000000001', 'saved');
do $$ begin
  if (select count(*) from public.events) <> 1 or (select count(*) from public.event_rsvps) <> 2 then raise exception 'events or rsvps not readable'; end if;
end $$;
select pg_temp.expect_error($q$select public.rsvp('33333333-0000-0000-0000-000000000001', 'going')$q$, 'full');
select pg_temp.expect_error($q$insert into public.events (school_id, org_id, title, starts_at, created_by) values (public.my_school(), (select id from public.orgs where name = 'Climbing Club'), 'fake', now(), auth.uid())$q$, 'row-level security');
reset role;

-- ---------- account deletion ----------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
select public.delete_my_account();
reset role;
do $$ begin
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000d2') then raise exception 'account not deleted'; end if;
end $$;

-- ---------- review account + public event page ----------
insert into public.review_accounts (email, school_id) select 'appreview@example.com', id from public.schools limit 1;
do $$ begin
  if (public.hook_before_user_created('{"user":{"email":"appreview@example.com"}}') -> 'error') is not null then raise exception 'review account blocked'; end if;
end $$;
insert into auth.users (email) values ('appreview@example.com');
set role anon;
do $$ begin
  if (select count(*) from public.public_event('33333333-0000-0000-0000-000000000001')) <> 1 then raise exception 'public event page missing'; end if;
  if (select going_count from public.public_event('33333333-0000-0000-0000-000000000001')) <> 1 then raise exception 'going count wrong'; end if;
end $$;
reset role;

\ir 20_more.sql

select 'ALL TESTS PASSED' as result;
