-- Moderation, org tools, chat extras, location groups, services, alumni. Included from 10_flows.sql.
-- People: a = Jamie (blocked Maya), b = Ava (verified, owns Climbing Club), c = Maya (member), d1 = extra.
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'
\set C '00000000-0000-0000-0000-00000000000c'
\set D '00000000-0000-0000-0000-0000000000d1'
\set EV '33333333-0000-0000-0000-000000000001'
select set_config('t.club', (select id::text from public.orgs where name = 'Climbing Club'), false);

-- ---------- moderation ----------
select pg_temp.as_user(:'D');
select pg_temp.expect_error($q$select * from public.mod_queue()$q$, 'mods only');
insert into public.posts (id, school_id, author_id, body) values ('44444444-0000-0000-0000-000000000001', public.my_school(), auth.uid(), 'buy my essay service');
reset role;
select pg_temp.as_user(:'C'); select public.report('post', '44444444-0000-0000-0000-000000000001', 'spam'); reset role;
insert into public.admins (user_id) values (:'A');
select pg_temp.as_user(:'A');
do $$ declare r record; begin
  select * into r from public.mod_queue() where target_type = 'post';
  if r.summary is distinct from 'buy my essay service' then raise exception 'queue summary wrong: %', r.summary; end if;
  perform public.mod_resolve(r.id, 'suspend', 'spam');
  if exists (select 1 from public.mod_queue() where target_type = 'post') then raise exception 'report still open'; end if;
end $$;
reset role;
select pg_temp.as_user(:'C');
do $$ begin
  if exists (select 1 from public.posts where id = '44444444-0000-0000-0000-000000000001') then raise exception 'hidden post still visible'; end if;
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000d1') then raise exception 'suspended profile visible'; end if;
end $$;
reset role;
select pg_temp.as_user(:'D');
select pg_temp.expect_error($q$insert into public.posts (school_id, author_id, body) values (public.my_school(), auth.uid(), 'again')$q$, 'paused');
select pg_temp.expect_error($q$update public.profiles set suspended_at = null where id = auth.uid()$q$, 'dedicated action');
select pg_temp.expect_error($q$select public.mod_unsuspend(auth.uid())$q$, 'mods only');
reset role;
select pg_temp.as_user(:'A'); select public.mod_unsuspend(:'D');
select public.mod_review_org(current_setting('t.club')::uuid, true);
reset role;
select pg_temp.as_user(:'D');
insert into public.posts (school_id, author_id, body) values (public.my_school(), auth.uid(), 'back');
do $$ begin
  if (select count(*) from public.posts where kind = 'new_org') <> 1 then raise exception 'approved org should be announced'; end if;
end $$;
select pg_temp.expect_error($q$insert into public.posts (school_id, author_id, kind, body) values (public.my_school(), auth.uid(), 'new_org', 'fake')$q$, 'row-level security');
reset role;

-- ---------- org tools ----------
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$select public.invite_member(current_setting('t.club')::uuid, '00000000-0000-0000-0000-0000000000d1')$q$, 'officers only');
select pg_temp.expect_error($q$select public.open_checkin('33333333-0000-0000-0000-000000000001')$q$, 'hosts only');
reset role;
select pg_temp.as_user(:'B');
select public.invite_member(current_setting('t.club')::uuid, :'D');
do $$ begin
  if (select count(*) from public.org_requests(current_setting('t.club')::uuid)) <> 1 then raise exception 'invite not listed'; end if;
end $$;
insert into public.org_dues (id, org_id, title, amount_cents, created_by)
values ('55555555-0000-0000-0000-000000000001', current_setting('t.club')::uuid, 'fall dues', 2500, auth.uid());
select public.mark_dues('55555555-0000-0000-0000-000000000001', :'C', true);
select set_config('t.code', public.open_checkin(:'EV'), false);
select public.set_checkin_rotating(:'EV', false);  -- the test types the kept code; rotating codes are tested in their own file
insert into public.org_points (org_id, user_id, points, reason, given_by) values (current_setting('t.club')::uuid, :'C', 5, 'set routes', auth.uid());
reset role;
select pg_temp.as_user(:'D');
select public.join_org(current_setting('t.club')::uuid);
do $$ begin
  if (select count(*) from public.notifications where kind = 'org_invite') <> 1 then raise exception 'invite notification missing'; end if;
  if (select count(*) from public.org_dues) <> 1 then raise exception 'member should see dues'; end if;
  if (select count(*) from public.org_dues_payments) <> 0 then raise exception 'other people''s payments visible'; end if;
end $$;
select pg_temp.expect_error($q$insert into public.event_ratings (event_id, user_id, stars) values ('33333333-0000-0000-0000-000000000001', auth.uid(), 5)$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'C');
do $$ begin
  if (select count(*) from public.org_dues_payments) <> 1 then raise exception 'own dues payment hidden'; end if;
  if (select points from public.org_points_totals where user_id = auth.uid()) <> 5 then raise exception 'points total wrong'; end if;
end $$;
select pg_temp.expect_error($q$select public.mark_dues('55555555-0000-0000-0000-000000000001', auth.uid(), false)$q$, 'officers only');
select pg_temp.expect_error($q$insert into public.org_points (org_id, user_id, points, reason, given_by) values (current_setting('t.club')::uuid, auth.uid(), 99, 'me', auth.uid())$q$, 'row-level security');
select pg_temp.expect_error($q$select * from public.event_checkins$q$, 'permission denied');
select pg_temp.expect_error($q$select public.check_in('33333333-0000-0000-0000-000000000001', 'nope')$q$, 'code isn');
update public.event_rsvps set checked_in_at = now() where user_id = auth.uid();
do $$ begin if exists (select 1 from public.event_rsvps where checked_in_at is not null) then raise exception 'checked in without the code'; end if; end $$;
select public.check_in(:'EV', current_setting('t.code'));
select pg_temp.expect_error($q$insert into public.event_ratings (event_id, user_id, stars) values ('33333333-0000-0000-0000-000000000001', auth.uid(), 5)$q$, 'row-level security');  -- not over yet
reset role;
update public.events set starts_at = now() - interval '3 hours' where id = :'EV';
select pg_temp.as_user(:'C');
insert into public.event_ratings (event_id, user_id, stars) values (:'EV', auth.uid(), 4);
reset role;
select pg_temp.as_user(:'B');
do $$ declare r record; begin
  select * into r from public.org_attendance(current_setting('t.club')::uuid);
  if r.checked_in <> 1 then raise exception 'attendance wrong: %', r.checked_in; end if;
  if (select count(*) from public.event_checked_in('33333333-0000-0000-0000-000000000001')) <> 1 then raise exception 'checked-in list wrong'; end if;
  if (select average from public.event_rating_summary('33333333-0000-0000-0000-000000000001')) <> 4 then raise exception 'rating summary wrong'; end if;
end $$;
select pg_temp.expect_error($q$select public.remove_member(current_setting('t.club')::uuid, auth.uid())$q$, 'owners can');
select public.remove_member(current_setting('t.club')::uuid, :'D');
do $$ begin
  if exists (select 1 from public.org_members where user_id = '00000000-0000-0000-0000-0000000000d1') then raise exception 'member not removed'; end if;
end $$;
reset role;

-- ---------- chat extras ----------
select pg_temp.as_user(:'C'); select public.request_friend(:'B'); reset role;
select pg_temp.as_user(:'B'); select public.request_friend(:'C');
select set_config('t.grp', public.create_group('study', array[:'C']::uuid[])::text, false);
insert into public.messages (id, thread_id, sender_id, body) values ('66666666-0000-0000-0000-000000000001', current_setting('t.grp')::uuid, auth.uid(), 'library at 7?');
select set_config('t.poll', public.create_poll(current_setting('t.grp')::uuid, 'which day?', array['mon', 'tue'])::text, false);
select public.share_event(current_setting('t.grp')::uuid, :'EV');
select pg_temp.expect_error($q$select public.add_to_group(current_setting('t.grp')::uuid, '00000000-0000-0000-0000-0000000000d1')$q$, 'friends only');
select public.rename_group(current_setting('t.grp')::uuid, 'study crew');
reset role;
select pg_temp.as_user(:'C');
select public.react('66666666-0000-0000-0000-000000000001', 'like');
select public.react('66666666-0000-0000-0000-000000000001', 'love');
do $$ begin
  if (select count(*) from public.message_reactions where reaction = 'love') <> 1 or (select count(*) from public.message_reactions) <> 1 then raise exception 'reaction should be replaced'; end if;
end $$;
update public.messages set body = 'edited by someone else' where id = '66666666-0000-0000-0000-000000000001';
select pg_temp.expect_error($q$select public.unsend_message('66666666-0000-0000-0000-000000000001')$q$, 'your own');
select public.vote_poll(current_setting('t.poll')::uuid, 0);
select public.vote_poll(current_setting('t.poll')::uuid, 1);
do $$ begin
  if (select count(*) from public.poll_votes) <> 1 or (select option_idx from public.poll_votes) <> 1 then raise exception 'single-choice poll kept two votes'; end if;
  if (select count(*) from public.messages where kind = 'share') <> 2 then raise exception 'poll and event share should be messages'; end if;
  if (select name from public.threads where id = current_setting('t.grp')::uuid) <> 'study crew' then raise exception 'rename failed'; end if;
end $$;
select pg_temp.expect_error($q$select public.vote_poll(current_setting('t.poll')::uuid, 5)$q$, 'no such option');
select pg_temp.expect_error($q$select public.close_poll(current_setting('t.poll')::uuid)$q$, 'made the poll');
select pg_temp.expect_error($q$insert into public.messages (thread_id, sender_id, body, reply_to) select id, auth.uid(), 'x', '66666666-0000-0000-0000-000000000001' from public.threads where kind = 'org_channel' limit 1$q$, 'another chat');
reset role;
select pg_temp.as_user(:'D');
select pg_temp.expect_error($q$select public.react('66666666-0000-0000-0000-000000000001', 'like')$q$, 'message not found');
select pg_temp.expect_error($q$select public.vote_poll(current_setting('t.poll')::uuid, 0)$q$, 'poll not found');
reset role;
select pg_temp.as_user(:'B');
do $$ begin
  if (select body from public.messages where id = '66666666-0000-0000-0000-000000000001') <> 'library at 7?' then raise exception 'someone else edited a message'; end if;
end $$;
select public.close_poll(current_setting('t.poll')::uuid);
select public.unsend_message('66666666-0000-0000-0000-000000000001');
do $$ begin
  if (select body from public.messages where id = '66666666-0000-0000-0000-000000000001') is not null then raise exception 'unsent message kept its text'; end if;
  if (select count(*) from public.message_reactions) <> 0 then raise exception 'reactions should go with the message'; end if;
end $$;
reset role;
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$select public.vote_poll(current_setting('t.poll')::uuid, 0)$q$, 'closed');
select public.leave_group(current_setting('t.grp')::uuid);
do $$ begin
  if exists (select 1 from public.threads where id = current_setting('t.grp')::uuid) then raise exception 'left group still visible'; end if;
end $$;
reset role;

-- ---------- location groups ----------
select pg_temp.as_user(:'B'); update public.profiles set location_mode = 'friends' where id = auth.uid(); select public.set_my_location(42.73, -73.68, 'Union'); reset role;  -- new accounts start on close friends (280)
select pg_temp.as_user(:'C');
do $$ begin if (select count(*) from public.user_locations) <> 1 then raise exception 'friend location hidden'; end if; end $$;
reset role;
select pg_temp.as_user(:'B');
update public.profiles set location_mode = 'groups' where id = auth.uid();
insert into public.share_groups (id, name) values ('77777777-0000-0000-0000-000000000001', 'roommates');
select pg_temp.expect_error($q$insert into public.share_group_members values ('77777777-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1')$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'C');
do $$ begin
  if (select count(*) from public.user_locations) <> 0 then raise exception 'location visible outside groups'; end if;
  if (select count(*) from public.share_groups where owner_id <> auth.uid()) <> 0 then raise exception 'someone else''s groups visible'; end if;
end $$;
reset role;
select pg_temp.as_user(:'B'); insert into public.share_group_members values ('77777777-0000-0000-0000-000000000001', :'C'); reset role;
select pg_temp.as_user(:'C');
do $$ begin if (select count(*) from public.user_locations) <> 1 then raise exception 'group member can''t see location'; end if; end $$;
reset role;
select pg_temp.as_user(:'B'); update public.share_groups set active = false; reset role;
select pg_temp.as_user(:'C');
do $$ begin if (select count(*) from public.user_locations) <> 0 then raise exception 'switched-off group still shares'; end if; end $$;
reset role;

-- ---------- services ----------
select pg_temp.as_user(:'B');
insert into public.services (id, school_id, title, category, price_cents) values ('88888888-0000-0000-0000-000000000001', public.my_school(), 'calc 2 tutoring', 'tutoring', 2000);
insert into public.service_slots (id, service_id, starts_at) values ('88888888-0000-0000-0000-0000000000a1', '88888888-0000-0000-0000-000000000001', now() + interval '1 day');
select pg_temp.expect_error($q$select public.book_slot('88888888-0000-0000-0000-0000000000a1')$q$, 'your own');
reset role;
select pg_temp.as_user(:'C'); select public.book_slot('88888888-0000-0000-0000-0000000000a1', 'chapter 7') is not null as booked; reset role;
select pg_temp.as_user(:'D');
select pg_temp.expect_error($q$select public.book_slot('88888888-0000-0000-0000-0000000000a1')$q$, 'just took');
do $$ begin if (select count(*) from public.service_slots) <> 0 then raise exception 'booked slot visible to others'; end if; end $$;
select pg_temp.expect_error($q$select public.cancel_booking('88888888-0000-0000-0000-0000000000a1')$q$, 'not found');
reset role;
select pg_temp.as_user(:'C'); select public.cancel_booking('88888888-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($q$update public.profiles set interests = array['1','2','3','4','5','6','7','8','9'] where id = auth.uid()$q$, 'check constraint');
update public.profiles set interests = array['climbing', 'film'] where id = auth.uid();
reset role;
select pg_temp.as_user(:'D');
do $$ begin
  if (select count(*) from public.service_slots) <> 1 then raise exception 'cancelled slot should reopen'; end if;
  if (select interests[1] from public.profile_cards where id = '00000000-0000-0000-0000-00000000000c') <> 'climbing' then raise exception 'interests not on card'; end if;
end $$;
select pg_temp.expect_error($q$select public.graduate_class()$q$, 'permission denied');
reset role;

-- unfriending drops the person from location groups
select pg_temp.as_user(:'B'); select public.remove_friend(:'C');
do $$ begin if (select count(*) from public.share_group_members) <> 0 then raise exception 'ex-friend still in group'; end if; end $$;
reset role;

-- ---------- alumni ----------
select set_config('rally.bypass', 'on', false);
update public.profiles set class_year = 2020, personal_email = 'jamie@gmail.com' where id = :'A';
select set_config('rally.bypass', 'off', false);
do $$ begin
  if public.graduate_class() < 1 then raise exception 'nobody graduated'; end if;
  if (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000a') <> 'alum' then raise exception 'role not moved to alum'; end if;
  if (select email from auth.users where id = '00000000-0000-0000-0000-00000000000a') <> 'jamie@gmail.com' then raise exception 'sign-in email not moved'; end if;
  if (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000b') <> 'student' then raise exception 'current student graduated early'; end if;
end $$;

-- ---------- deals ----------
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$insert into public.deals (school_id, business, title, created_by) values (public.my_school(), 'Collar City Bagels', '15% off', auth.uid())$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'A');
insert into public.deals (school_id, business, title, created_by) values (public.my_school(), 'Collar City Bagels', '15% off', auth.uid());
insert into public.deals (school_id, business, title, created_by, ends_at) values (public.my_school(), 'Old Deal', 'expired', auth.uid(), now() - interval '1 day');
reset role;
select pg_temp.as_user(:'C');
do $$ begin if (select count(*) from public.deals) <> 1 then raise exception 'students should see only live deals'; end if; end $$;
reset role;

-- ---------- class spaces + schedule ----------
select pg_temp.as_user(:'C');
update public.profiles set class_year = 2028 where id = auth.uid();
do $$ begin
  if (select count(*) from public.threads where class_year = 2028 and class_channel is null) <> 1 then raise exception 'class space not joined'; end if;
end $$;
select set_config('t.cls', public.my_class_space()::text, false);
select pg_temp.expect_error($q$select public.leave_group(current_setting('t.cls')::uuid)$q$, 'class space');
select pg_temp.expect_error($q$select public.rename_group(current_setting('t.cls')::uuid, 'mine now')$q$, 'class space');
insert into public.messages (thread_id, sender_id, body) values (current_setting('t.cls')::uuid, auth.uid(), 'hi 28');
insert into public.class_blocks (title, days, start_min, end_min) values ('Data Structures', array[1,4]::smallint[], 600, 710);
select pg_temp.expect_error($q$insert into public.class_blocks (title, days, start_min, end_min) values ('bad', array[9]::smallint[], 600, 710)$q$, 'check constraint');
reset role;
select pg_temp.as_user(:'D');
update public.profiles set class_year = 2028 where id = auth.uid();
do $$ begin
  if (select count(*) from public.messages m join public.threads t on t.id = m.thread_id where t.class_year = 2028) <> 1 then raise exception 'classmate can''t see the class space'; end if;
  if (select count(*) from public.class_blocks) <> 0 then raise exception 'non-friend sees a schedule'; end if;
end $$;
update public.profiles set class_year = 2029 where id = auth.uid();
do $$ begin
  -- a class space has channels too (116), so check every class thread they can see is the new year's
  if (select count(*) from public.threads where class_year is not null and class_channel is null) <> 1 or exists (select 1 from public.threads where class_year is not null and class_year <> 2029) then raise exception 'changing year should move spaces'; end if;
end $$;
reset role;

-- ---------- study spots ----------
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$insert into public.study_spots (school_id, name, created_by) values (public.my_school(), 'Folsom 3rd floor', auth.uid())$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'A');
insert into public.study_spots (id, school_id, name, created_by) values ('99999999-0000-0000-0000-000000000001', public.my_school(), 'Folsom 3rd floor', auth.uid());
reset role;
select pg_temp.as_user(:'C'); select public.study_check_in('99999999-0000-0000-0000-000000000001', 90, 'orgo'); select public.study_check_in('99999999-0000-0000-0000-000000000001', 60); reset role;
select pg_temp.as_user(:'D');
do $$ begin
  if (select people from public.spot_counts()) <> 1 then raise exception 'head count wrong'; end if;
  if (select count(*) from public.study_checkins) <> 0 then raise exception 'non-friend sees who is studying'; end if;
end $$;
reset role;
select pg_temp.as_user(:'C'); select public.study_check_out();
do $$ begin if (select count(*) from public.spot_counts()) <> 0 then raise exception 'check-out failed'; end if; end $$;
reset role;

-- ---------- move-out swap + housing ----------
select pg_temp.as_user(:'C');
insert into public.listings (id, school_id, kind, title, price_cents, category) values ('aaaaaaaa-0000-0000-0000-000000000001', public.my_school(), 'item', 'mini fridge', 4000, 'kitchen');
reset role;
select pg_temp.as_user(:'D');
do $$ begin if (select count(*) from public.listings) <> 1 then raise exception 'listing not visible to the school'; end if; end $$;
update public.listings set price_cents = 1 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.expect_error($q$insert into public.listings (school_id, seller_id, kind, title, price_cents) values (public.my_school(), '00000000-0000-0000-0000-00000000000c', 'item', 'not mine', 0)$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'C');
do $$ begin if (select price_cents from public.listings where id = 'aaaaaaaa-0000-0000-0000-000000000001') <> 4000 then raise exception 'someone else changed a listing'; end if; end $$;
update public.listings set status = 'gone' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
reset role;
select pg_temp.as_user(:'D');
do $$ begin if (select count(*) from public.listings) <> 0 then raise exception 'sold listing still visible'; end if; end $$;
reset role;

-- ---------- stories ----------
select pg_temp.as_user(:'D'); select public.request_friend(:'C'); reset role;
select pg_temp.as_user(:'C'); select public.request_friend(:'D');
insert into public.stories (image_path, caption) values ('c/story.jpg', 'at the union');
select pg_temp.expect_error($q$insert into public.stories (image_path, expires_at) values ('c/long.jpg', now() + interval '30 days')$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'D');
do $$ begin if (select count(*) from public.stories) <> 1 then raise exception 'friend can''t see the story'; end if; end $$;
reset role;
select pg_temp.as_user(:'B');
do $$ begin if (select count(*) from public.stories) <> 0 then raise exception 'non-friend sees a story'; end if; end $$;
reset role;
update public.stories set expires_at = now() - interval '1 minute';
select pg_temp.as_user(:'D');
do $$ begin if (select count(*) from public.stories) <> 0 then raise exception 'expired story still visible'; end if; end $$;
reset role;

-- ---------- rush ----------
update public.orgs set kind = 'greek' where name = 'Climbing Club';
select pg_temp.as_user(:'B');
select pg_temp.expect_error($q$select public.rush_sign_up(current_setting('t.club')::uuid)$q$, 'already a member');
reset role;
select pg_temp.as_user(:'D');
select public.rush_sign_up(current_setting('t.club')::uuid, 'met you at the cookout');
select pg_temp.expect_error($q$select public.rush_respond(current_setting('t.club')::uuid, true)$q$, 'no bid');
select pg_temp.expect_error($q$select public.rush_set(current_setting('t.club')::uuid, auth.uid(), 'bid')$q$, 'officers only');
reset role;
select pg_temp.as_user(:'C');
do $$ begin if (select count(*) from public.rush_interest) <> 0 then raise exception 'a member can see who is rushing'; end if; end $$;
reset role;
select pg_temp.as_user(:'B');
do $$ begin if (select count(*) from public.rush_interest) <> 1 then raise exception 'officer can''t see the rush list'; end if; end $$;
select pg_temp.expect_error($q$select public.rush_set(current_setting('t.club')::uuid, '00000000-0000-0000-0000-0000000000d1', 'accepted')$q$, 'officers can set');
select public.rush_set(current_setting('t.club')::uuid, :'D', 'bid');
reset role;
select pg_temp.as_user(:'D');
select public.rush_respond(current_setting('t.club')::uuid, true);
do $$ begin
  if public.org_role(current_setting('t.club')::uuid) is distinct from 'member' then raise exception 'accepting a bid should make you a member'; end if;
end $$;
reset role;

-- ---------- live votes ----------
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$select public.start_live_vote('33333333-0000-0000-0000-000000000001', 'best pitch?', array['a', 'b'])$q$, 'hosts only');
reset role;
select pg_temp.as_user(:'B');
select set_config('t.lv', public.start_live_vote(:'EV', 'best pitch?', array['team a', 'team b'])::text, false);
reset role;
select pg_temp.as_user(:'C');
select public.cast_live_vote(current_setting('t.lv')::uuid, 0);
select public.cast_live_vote(current_setting('t.lv')::uuid, 1);
select pg_temp.expect_error($q$select public.cast_live_vote(current_setting('t.lv')::uuid, 7)$q$, 'no such option');
do $$ begin if (select count(*) from public.live_vote_results(current_setting('t.lv')::uuid)) <> 0 then raise exception 'voters see the tally before it closes'; end if; end $$;
reset role;
select pg_temp.as_user(:'D'); select public.cast_live_vote(current_setting('t.lv')::uuid, 1);
do $$ begin if (select count(*) from public.live_ballots) <> 1 then raise exception 'ballots should be secret'; end if; end $$;
reset role;
select pg_temp.as_user(:'B');
do $$ begin if (select votes from public.live_vote_results(current_setting('t.lv')::uuid) where option_idx = 1) <> 2 then raise exception 'host tally wrong'; end if; end $$;
select public.close_live_vote(current_setting('t.lv')::uuid);
reset role;
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$select public.cast_live_vote(current_setting('t.lv')::uuid, 0)$q$, 'closed');
do $$ begin if (select votes from public.live_vote_results(current_setting('t.lv')::uuid) where option_idx = 1) <> 2 then raise exception 'results should show after closing'; end if; end $$;
reset role;

-- ---------- folders + wrapped ----------
select pg_temp.as_user(:'C');
update public.thread_members set folder = 'projects' where user_id = auth.uid();
do $$ declare w jsonb := public.my_wrapped(); begin
  if (select count(*) from public.thread_members where folder = 'projects') < 1 then raise exception 'folder not saved'; end if;
  if (w->>'events')::int < 1 or (w->>'checked_in')::int < 1 then raise exception 'wrapped missed an event: %', w; end if;
  if w->>'top_org' is distinct from 'Climbing Club' then raise exception 'wrapped top org wrong: %', w; end if;
end $$;
reset role;
select pg_temp.as_user(:'B');
do $$ begin if (public.my_wrapped()->>'tasks_done')::int < 1 then raise exception 'wrapped missed a task'; end if; end $$;
update public.thread_members set folder = 'x' where user_id <> auth.uid();
reset role;
do $$ begin if exists (select 1 from public.thread_members where folder = 'x') then raise exception 'someone set another person''s folder'; end if; end $$;

-- ---------- guest view ----------
select pg_temp.as_user(:'B');
insert into public.events (school_id, org_id, title, starts_at, created_by) values (public.my_school(), current_setting('t.club')::uuid, 'open climb', now() + interval '3 days', auth.uid());
insert into public.events (school_id, org_id, title, starts_at, created_by, visibility) values (public.my_school(), current_setting('t.club')::uuid, 'members only', now() + interval '3 days', auth.uid(), 'org');
reset role;
set role anon;
do $$ begin
  if (select count(*) from public.public_events('rpi') where title = 'open climb') <> 1 then raise exception 'guest can''t see a campus event'; end if;
  if exists (select 1 from public.public_events('RPI') where title = 'members only') then raise exception 'guest sees a members-only event'; end if;
  if (select members from public.public_orgs('RPI') where name = 'Climbing Club') < 1 then raise exception 'guest org list wrong'; end if;
  if (select count(*) from public.public_school('rpi')) <> 1 then raise exception 'school lookup failed'; end if;
end $$;
reset role;

-- ---------- org notes ----------
select pg_temp.as_user(:'B');
insert into public.org_notes (org_id, kind, title, body, author_id) values (current_setting('t.club')::uuid, 'meeting', 'nov 30 meeting', 'voted on the spring trip', auth.uid());
insert into public.org_notes (org_id, kind, title, body, author_id) values (current_setting('t.club')::uuid, 'handoff', 'booking the wall', 'email the gym a week ahead', auth.uid());
reset role;
select pg_temp.as_user(:'C');
do $$ begin if (select count(*) from public.org_notes) <> 1 then raise exception 'members should see meeting notes only'; end if; end $$;
select pg_temp.expect_error($q$insert into public.org_notes (org_id, title, author_id) values (current_setting('t.club')::uuid, 'mine', auth.uid())$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'A');
do $$ begin if (select count(*) from public.org_notes) <> 0 then raise exception 'outsiders see org notes'; end if; end $$;
reset role;

-- ---------- elections ----------
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$select public.start_election(current_setting('t.club')::uuid, 'treasurer')$q$, 'officers only');
reset role;
select pg_temp.as_user(:'B'); select set_config('t.el', public.start_election(current_setting('t.club')::uuid, 'treasurer')::text, false); reset role;
select pg_temp.as_user(:'C'); select public.run_for(current_setting('t.el')::uuid, 'i like spreadsheets'); reset role;
select pg_temp.as_user(:'D');
select public.run_for(current_setting('t.el')::uuid);
select public.cast_ballot(current_setting('t.el')::uuid, :'C');
do $$ begin
  if (select count(*) from public.election_results(current_setting('t.el')::uuid)) <> 0 then raise exception 'results visible before closing'; end if;
  if public.election_turnout(current_setting('t.el')::uuid) <> 1 then raise exception 'turnout wrong'; end if;
end $$;
reset role;
select pg_temp.as_user(:'B'); select public.cast_ballot(current_setting('t.el')::uuid, :'C');
do $$ begin if (select count(*) from public.election_votes) <> 1 then raise exception 'ballots should be secret'; end if; end $$;
select pg_temp.expect_error($q$select public.cast_ballot(current_setting('t.el')::uuid, '00000000-0000-0000-0000-00000000000b')$q$, 'running');
select public.close_election(current_setting('t.el')::uuid);
reset role;
select pg_temp.as_user(:'A');
select pg_temp.expect_error($q$select * from public.election_results(current_setting('t.el')::uuid)$q$, 'not found');
reset role;
select pg_temp.as_user(:'C');
do $$ begin if (select votes from public.election_results(current_setting('t.el')::uuid) where candidate_id = auth.uid()) <> 2 then raise exception 'election count wrong'; end if; end $$;
select pg_temp.expect_error($q$select public.cast_ballot(current_setting('t.el')::uuid, auth.uid())$q$, 'closed');
reset role;

-- ---------- daily drop + photo of the week ----------
select pg_temp.as_user(:'C'); insert into public.drop_answers (body) values ('the union fries'); reset role;
select pg_temp.as_user(:'D');
do $$ begin if (select count(*) from public.drop_answers) <> 0 then raise exception 'saw a friend''s answer before answering'; end if; end $$;
insert into public.drop_answers (body) values ('moes');
do $$ begin if (select count(*) from public.drop_answers) <> 2 then raise exception 'friend answers hidden after answering'; end if; end $$;
select pg_temp.expect_error($q$insert into public.drop_answers (day, body) values (current_date - 3, 'backdated')$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'B');
insert into public.drop_answers (body) values ('not their friend');
do $$ begin if (select count(*) from public.drop_answers) <> 1 then raise exception 'non-friend answers visible'; end if; end $$;
insert into public.posts (school_id, author_id, org_id, kind, title, image_paths) values (public.my_school(), auth.uid(), current_setting('t.club')::uuid, 'recap', 'bouldering night', array['b/one.jpg', 'b/two.jpg']);
do $$ begin if (select image_path from public.photo_of_week()) <> 'b/one.jpg' then raise exception 'photo of the week missing'; end if; end $$;
reset role;

-- ---------- notifications, mute, unblock ----------
delete from public.notifications;
select pg_temp.as_user(:'C');
select set_config('t.g2', public.create_group('lab', array[:'D']::uuid[])::text, false);
insert into public.messages (thread_id, sender_id, body) values (current_setting('t.g2')::uuid, auth.uid(), 'one');
insert into public.messages (thread_id, sender_id, body) values (current_setting('t.g2')::uuid, auth.uid(), 'two');
reset role;
select pg_temp.as_user(:'D');
do $$ begin
  if (select count(*) from public.notifications where kind = 'message') <> 1 then raise exception 'expected one message notification, not a pile'; end if;
end $$;
select public.mark_read(current_setting('t.g2')::uuid);
do $$ begin if (select count(*) from public.notifications where kind = 'message' and read_at is null) <> 0 then raise exception 'opening the chat should clear it'; end if; end $$;
update public.thread_members set muted = true where thread_id = current_setting('t.g2')::uuid and user_id = auth.uid();
update public.profiles set muted_kinds = array['comment'] where id = auth.uid();
insert into public.posts (id, school_id, author_id, body) values ('44444444-0000-0000-0000-000000000009', public.my_school(), auth.uid(), 'anyone have a calc book');
reset role;
select pg_temp.as_user(:'C');
insert into public.messages (thread_id, sender_id, body) values (current_setting('t.g2')::uuid, auth.uid(), 'three');
insert into public.comments (target_type, target_id, author_id, body) values ('post', '44444444-0000-0000-0000-000000000009', auth.uid(), 'i do');
reset role;
select pg_temp.as_user(:'B'); select public.request_friend(:'D'); reset role;
select pg_temp.as_user(:'D');
do $$ begin
  if (select count(*) from public.notifications where kind = 'message' and read_at is null) <> 0 then raise exception 'muted chat still notifies'; end if;
  if (select count(*) from public.notifications where kind = 'comment') <> 0 then raise exception 'switched-off kind still notifies'; end if;
  if (select count(*) from public.notifications where kind = 'friend') <> 1 then raise exception 'friend request should notify'; end if;
end $$;
reset role;
select pg_temp.as_user(:'A');
do $$ begin if (select count(*) from public.my_blocks()) <> 1 then raise exception 'blocked list wrong'; end if; end $$;
select public.unblock_user(:'C');
reset role;
select pg_temp.as_user(:'C');
do $$ begin if not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a') then raise exception 'unblock did not restore visibility'; end if; end $$;
reset role;

-- ---------- opportunities ----------
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$insert into public.opportunities (school_id, title, who) values (public.my_school(), 'fake job', 'nobody')$q$, 'row-level security');
reset role;
select pg_temp.as_user(:'B');
insert into public.opportunities (id, school_id, org_id, title, who, pay, apply_url) values ('bbbbbbbb-0000-0000-0000-000000000001', public.my_school(), current_setting('t.club')::uuid, 'route setter', 'Climbing Club', '$16/hr', 'mailto:hello@rallyu.app');
select pg_temp.expect_error($q$insert into public.opportunities (school_id, org_id, title, who, apply_url) values (public.my_school(), current_setting('t.club')::uuid, 'bad link', 'x co', 'javascript:alert(1)')$q$, 'check constraint');
insert into public.opportunities (school_id, org_id, title, who, closes_at) values (public.my_school(), current_setting('t.club')::uuid, 'closed role', 'Climbing Club', current_date - 1);
reset role;
select pg_temp.as_user(:'C');
insert into public.opportunity_saves (opportunity_id) values ('bbbbbbbb-0000-0000-0000-000000000001');
do $$ begin if (select count(*) from public.opportunities) <> 1 then raise exception 'students should see open opportunities only'; end if; end $$;
reset role;
select pg_temp.as_user(:'D');
do $$ begin if (select count(*) from public.opportunity_saves) <> 0 then raise exception 'someone else''s saves visible'; end if; end $$;
reset role;

-- ---------- banners ----------
select pg_temp.as_user(:'C');
update public.profiles set banner_path = 'c/banner.jpg' where id = auth.uid();
select pg_temp.expect_error($q$select public.set_school_banner('c/school.jpg')$q$, 'only');
reset role;
select pg_temp.as_user(:'A'); select public.set_school_banner('a/school.jpg'); reset role;
select pg_temp.as_user(:'D');
do $$ begin
  if (select banner_path from public.profile_cards where id = '00000000-0000-0000-0000-00000000000c') <> 'c/banner.jpg' then raise exception 'profile banner not on card'; end if;
  if (select banner_path from public.schools limit 1) <> 'a/school.jpg' then raise exception 'school banner not set'; end if;
end $$;
reset role;

-- ---------- every table and view can be read without a policy loop ----------
select pg_temp.as_user(:'B');
do $$ declare r record; begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r', 'v') loop
    begin
      execute format('select count(*) from public.%I', r.relname);
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;


-- the store reviewer's account arrives ready to use
do $$
declare p public.profiles;
begin
  insert into public.review_accounts (email, school_id) select 'review@rallyu.app', id from public.schools limit 1 on conflict do nothing;
  insert into auth.users (id, email) values ('00000000-0000-4000-9000-0000000000aa', 'review@rallyu.app');
  select * into p from public.profiles where id = '00000000-0000-4000-9000-0000000000aa';
  if p.id is null or not p.onboarded or p.full_name <> 'App Review' then raise exception 'review account not ready'; end if;
  raise notice 'ok: review account ready';
end $$;

-- the reviewer becomes an officer of the demo robotics club when it exists
do $$
declare og uuid; uid uuid := '00000000-0000-4000-9000-0000000000aa';
begin
  insert into public.orgs (school_id, name, slug, initials, category, kind, status, created_by)
  select school_id, 'Demo Robotics', 'demo-robotics', 'RB', 'tech', 'club', 'active', id from public.profiles where id = uid returning id into og;
  perform public.review_join_org(uid);
  if not exists (select 1 from public.org_members where org_id = og and user_id = uid and role = 'officer') then raise exception 'reviewer not an officer'; end if;
  raise notice 'ok: reviewer runs the demo org';
end $$;

-- contacts: only hashes, only my school, and a daily cap
do $$
declare a uuid; b uuid; n int; h text := repeat('ab', 32);
begin
  select p1.id, p2.id into a, b from public.profiles p1 join public.profiles p2 on p2.school_id = p1.school_id and p2.id <> p1.id
   where p1.onboarded and p2.onboarded and p1.deleted_at is null and p2.deleted_at is null
     and not public.is_blocked_between(p1.id, p2.id) limit 1;
  perform set_config('request.jwt.claim.sub', b::text, false);
  perform public.set_phone(h);
  if not public.has_phone() then raise exception 'phone not saved'; end if;
  perform set_config('request.jwt.claim.sub', a::text, false);
  select count(*) into n from public.match_contacts(array[h, repeat('cd', 32)]);
  if n <> 1 then raise exception 'expected one contact match, got %', n; end if;
  begin perform public.set_phone('5185551234'); raise exception 'raw number accepted';
  exception when others then if sqlerrm = 'raw number accepted' then raise; end if; end;
  for i in 1..9 loop perform public.match_contacts(array[h]); end loop;
  begin perform public.match_contacts(array[h]); raise exception 'no daily cap';
  exception when others then if sqlerrm = 'no daily cap' then raise; end if; end;
  raise notice 'ok: contact matching';
end $$;

-- analytics: students can write events but only admins can read the summary
do $$
declare a uuid;
begin
  select id into a from public.profiles where onboarded and deleted_at is null and not public.is_admin(id) limit 1;
  perform set_config('request.jwt.claim.sub', a::text, false);
  perform public.track('[{"name":"screen","screen":"/campus","session":"s1"},{"name":"search","props":{"q":"Pizza"}},{"name":""}]'::jsonb);
  if (select count(*) from public.analytics_events where user_id = a) <> 2 then raise exception 'expected two analytics rows'; end if;
  begin perform public.analytics_summary(7); raise exception 'student read analytics';
  exception when others then if sqlerrm = 'student read analytics' then raise; end if; end;
  raise notice 'ok: analytics';
end $$;

-- interest profile: built from memberships, readable only by its owner
do $$
declare a uuid; r public.interest_profiles;
begin
  select m.user_id into a from public.org_members m where m.status = 'active' limit 1;
  perform set_config('request.jwt.claim.sub', a::text, false);
  r := public.my_interests();
  if r.user_id <> a or jsonb_array_length(r.categories) < 1 then raise exception 'no interests built'; end if;
  raise notice 'ok: interest profile';
end $$;

-- several dates on one event: sign-ups, a full date's waitlist, and the seat passing on
do $$
declare ev uuid; host uuid; a uuid; b uuid; d1 uuid; st text;
begin
  select e.id, e.created_by into ev, host from public.events e where e.created_by is not null and e.status = 'scheduled' and e.starts_at > now()
    and (select count(*) from public.profiles p where p.school_id = e.school_id and p.onboarded and p.deleted_at is null) >= 3 limit 1;
  select p.id into a from public.profiles p join public.events e on e.id = ev and e.school_id = p.school_id where p.onboarded and p.deleted_at is null and p.id <> host limit 1;
  select p.id into b from public.profiles p join public.events e on e.id = ev and e.school_id = p.school_id where p.onboarded and p.deleted_at is null and p.id not in (host, a) limit 1;
  perform set_config('request.jwt.claim.sub', host::text, false);
  perform public.set_event_dates(ev, jsonb_build_array(
    jsonb_build_object('starts_at', now() + interval '5 days', 'title', 'First trip', 'capacity', 1),
    jsonb_build_object('starts_at', now() + interval '12 days', 'title', 'Second trip', 'note', 'beginner night')));
  select id into d1 from public.event_dates where event_id = ev and title = 'First trip';
  if (select count(*) from public.event_dates where event_id = ev) <> 2 then raise exception 'dates not saved'; end if;
  perform set_config('request.jwt.claim.sub', a::text, false);
  st := public.date_rsvp(d1, true); if st <> 'going' then raise exception 'first sign-up should be going, got %', st; end if;
  begin perform public.set_event_dates(ev, '[]'::jsonb); raise exception 'non-host changed dates';
  exception when others then if sqlerrm = 'non-host changed dates' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', b::text, false);
  st := public.date_rsvp(d1, true); if st <> 'waitlist' then raise exception 'full date should waitlist, got %', st; end if;
  perform set_config('request.jwt.claim.sub', a::text, false);
  perform public.date_rsvp(d1, false);
  if (select status from public.event_date_rsvps where date_id = d1 and user_id = b) <> 'going' then raise exception 'waitlist did not move up'; end if;
  raise notice 'ok: event dates and waitlist';
end $$;

-- signing up with a guest who is on rally: they're unconfirmed until they say yes
do $$
declare ev uuid; host uuid; a uuid; b uuid; g uuid;
begin
  select e.id, e.created_by into ev, host from public.events e where e.created_by is not null and e.status = 'scheduled' and e.starts_at > now() and e.capacity is null and e.signups_close_at is null limit 1;
  update public.events set guests_max = 1, signup_required = true where id = ev;
  select p.id into a from public.profiles p join public.events e on e.id = ev and e.school_id = p.school_id where p.onboarded and p.deleted_at is null and p.id <> host limit 1;
  select p.id into b from public.profiles p join public.events e on e.id = ev and e.school_id = p.school_id where p.onboarded and p.deleted_at is null and p.id not in (host, a) and not public.is_blocked_between(a, p.id) limit 1;
  perform set_config('request.jwt.claim.sub', a::text, false);
  perform public.sign_up(ev, 'arriving a bit late', true, true);
  g := public.add_guest(ev, 'ignored', b);
  begin perform public.add_guest(ev, 'Second Guest'); raise exception 'guest limit ignored';
  exception when others then if sqlerrm = 'guest limit ignored' then raise; end if; end;
  if (select status from public.event_guests where id = g) <> 'unconfirmed' then raise exception 'guest should start unconfirmed'; end if;
  perform set_config('request.jwt.claim.sub', b::text, false);
  perform public.answer_guest(g, true);
  if (select status from public.event_guests where id = g) <> 'confirmed' then raise exception 'guest did not confirm'; end if;
  perform set_config('request.jwt.claim.sub', a::text, false);
  perform public.cancel_signup(ev);
  if exists (select 1 from public.event_guests where event_id = ev and host_user_id = a) then raise exception 'guests not cleared on cancel'; end if;
  raise notice 'ok: sign-ups and guests';
end $$;

-- places and profile recs
do $$
declare s uuid; u uuid; p uuid; r uuid; n int;
begin
  select school_id, id into s, u from public.profiles where school_id is not null limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  p := public.add_place('Test Diner', 'food');
  assert public.add_place('test diner', 'food') = p, 'same name gives the same place';
  r := public.set_rec('place', 'Test Diner', 'the pancakes', p);
  select likes into n from public.town_places() where id = p;
  assert n = 1, 'a place rec counts as a thumbs up';
  perform public.like_place(p, false);
  select likes into n from public.town_places() where id = p;
  assert n = 0, 'thumbs up taken back';
  perform public.set_rec('song', 'A song', 'someone', null, 'javascript:alert(1)');
  assert (select url from public.profile_recs where user_id = u and kind = 'song') is null, 'only https links are kept';
  delete from public.profile_recs where user_id = u; delete from public.places where id = p;
end $$;

-- news access: ask, a mod approves, then the org can post news
do $$
declare s uuid; u uuid; adm uuid; o uuid; r uuid; p uuid; failed boolean := false;
begin
  select m.user_id, m.org_id into u, o from public.org_members m join public.orgs g on g.id = m.org_id where m.role <> 'member' and g.status = 'active' and g.kind <> 'official' and g.news_cat is null limit 1;
  if u is null then raise notice 'no officer to test news with'; return; end if;
  perform set_config('request.jwt.claim.sub', u::text, false);
  begin perform public.post_news(o, 'We won the regional'); exception when others then failed := true; end;
  assert failed, 'no news before access';
  r := public.request_news(o, 'campus', 'wins and campus-wide announcements, about one a month');
  select school_id into s from public.orgs where id = o;
  select id into adm from public.profiles where school_id = s and id <> u limit 1;
  insert into public.admins (user_id) values (adm) on conflict do nothing;
  perform set_config('request.jwt.claim.sub', adm::text, false);
  perform public.decide_news(r, true, 'campus');
  perform set_config('request.jwt.claim.sub', u::text, false);
  p := public.post_news(o, 'We won the regional', 'first place out of 14 teams', 'saturday · Boston');
  assert (select news_cat from public.posts where id = p) = 'campus', 'news post carries its category';
  delete from public.posts where id = p; delete from public.news_requests where id = r; update public.orgs set news_cat = null where id = o;
end $$;

-- local: add a thing to do at a place, vote it, check in
do $$
declare u uuid; p uuid; a uuid; v uuid; j jsonb;
begin
  select id into u from public.profiles where school_id is not null limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  p := public.add_place('Test Park', 'outdoors');
  a := public.add_act(p, 'Watch the sunset');
  v := public.place_check_in(p, 'watch the sunset', null, 'nice');
  select x into j from jsonb_array_elements(public.local_places()) x where x ->> 'id' = p::text;
  assert (j ->> 'went')::int = 1 and (j -> 'acts' -> 0 ->> 'up')::int = 1 and (j -> 'acts' -> 0 ->> 'mine')::boolean, 'check-in and vote show on the place';
  perform public.vote_act(a, false);
  delete from public.visits where id = v; delete from public.places where id = p;
end $$;

-- admin school switch: my_school follows the pick for admins only
do $$
declare u uuid; adm uuid; home uuid; other uuid;
begin
  insert into public.schools (name, short_name, email_domains, city) values ('Test U', 'TU', '{testu.edu}', 'Testville') returning id into other;
  select id, school_id into u, home from public.profiles where school_id is not null and id not in (select user_id from public.admins) limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('rally.bypass', 'on', true); update public.profiles set view_school_id = other where id = u; perform set_config('rally.bypass', 'off', true);
  assert public.my_school() = home, 'non-admins ignore the switch';
  select user_id into adm from public.admins limit 1;
  if adm is null then insert into public.admins (user_id) select id from public.profiles where id <> u and school_id is not null limit 1 returning user_id into adm; end if;
  perform set_config('request.jwt.claim.sub', adm::text, false);
  perform public.admin_view_school(other);
  assert public.my_school() = other, 'admin sees the school they picked';
  perform public.admin_view_school(null);
  assert public.my_school() = (select school_id from public.profiles where id = adm), 'and can switch back';
  update public.profiles set view_school_id = null where id = u;
  delete from public.schools where id = other;
end $$;

-- waitlist: a school not on Rally gets a list; a school on Rally signs in as usual
do $$
declare j jsonb; k jsonb;
begin
  insert into public.edu_domains (domain, name, school_key) values ('testcornell.edu', 'Test Cornell', 'testcornell.edu') on conflict do nothing;
  perform set_config('request.jwt.claim.sub', '', false);
  assert public.email_check('someone@rpi.edu') ->> 'state' = 'open', 'rpi is open';
  assert public.email_check('someone@gmail.com') ->> 'state' = 'other', 'gmail goes to normal sign-in';
  j := public.email_check('a@g.testcornell.edu');
  assert j ->> 'state' = 'waitlist' and j ->> 'name' = 'Test Cornell', 'subdomain maps to the school';
  j := public.join_waitlist('a@testcornell.edu');
  k := public.join_waitlist('b@testcornell.edu', null, 'testcornell.edu');
  assert (k ->> 'count')::int = 2 and (k ->> 'position')::int = 2, 'counted and placed';
  perform public.join_waitlist('a@testcornell.edu');
  assert (public.waitlist_count('testcornell.edu') ->> 'count')::int = 2, 'joining twice counts once';
  j := public.join_waitlist('x@unknowncollege.edu', 'Unknown College');
  assert j ->> 'name' = 'Unknown College', 'unknown .edu takes the typed name';
  perform public.waitlist_rep('b@testcornell.edu', 'i run the biggest club here');
  delete from public.waitlist where school_key in ('testcornell.edu', 'unknowncollege.edu');
  delete from public.edu_domains where domain = 'testcornell.edu';
end $$;

-- referrals and founding members
do $$
declare a jsonb; b jsonb; adm uuid; s uuid; nu uuid := gen_random_uuid();
begin
  insert into public.edu_domains (domain, name, school_key) values ('reftest.edu', 'Ref Test College', 'reftest.edu') on conflict do nothing;
  perform set_config('request.jwt.claim.sub', '', false);
  a := public.join_waitlist('first@reftest.edu');
  b := public.join_waitlist('friend@reftest.edu', null, a ->> 'code');
  perform public.join_waitlist('friend2@reftest.edu', null, a ->> 'code');
  assert (public.waitlist_me('first@reftest.edu') ->> 'brought')::int = 2, 'two came in on the first link';
  assert (public.ref_info(a ->> 'code') ->> 'name') = 'Ref Test College', 'link knows its school';
  select user_id into adm from public.admins limit 1;
  perform set_config('request.jwt.claim.sub', adm::text, false);
  assert (select count(*) from public.waitlist_people('reftest.edu') where first and email = 'first@reftest.edu') = 1, 'admin sees who started it';
  s := public.launch_school('reftest.edu', 'Ref Test College', 'RTC', 'Testville');
  assert exists (select 1 from public.founding_members where email = 'first@reftest.edu'), 'starter is a founding member';
  perform set_config('request.jwt.claim.sub', '', false);
  assert public.email_check('first@reftest.edu') ->> 'state' = 'open', 'school is open now';
  insert into auth.users (id, email) values (nu, 'first@reftest.edu');
  assert (select founding from public.profiles where id = nu), 'badge on sign-up';
  delete from auth.users where id = nu;
  delete from public.profiles where id = nu;
  delete from public.founding_members where school_key = 'reftest.edu';
  delete from public.waitlist where school_key = 'reftest.edu';
  delete from public.schools where id = s;
  delete from public.edu_domains where domain = 'reftest.edu';
end $$;

-- club directory: listed clubs show, sample clubs don't, claiming clears "unclaimed"
do $$
declare s uuid; o uuid; u uuid; d jsonb;
begin
  select id into s from public.schools where short_name = 'RPI' limit 1;
  insert into public.orgs (school_id, name, slug, category, status, listed, unclaimed) values (s, 'Test Kayak Club', 'test-kayak-club', 'sports', 'active', true, true) returning id into o;
  insert into public.orgs (school_id, name, slug, category, status, listed) values (s, 'Demo Thing', 'demo-thing', 'sports', 'active', true);
  d := public.public_club_directory('rpi');
  assert exists (select 1 from jsonb_array_elements(d -> 'clubs') x where x ->> 'slug' = 'test-kayak-club'), 'club listed';
  assert exists (select 1 from jsonb_array_elements(d -> 'clubs') x where x ->> 'slug' = 'demo-thing'), 'clubs on rally shown';
  assert (public.public_club('RPI', 'test-kayak-club') ->> 'unclaimed')::boolean, 'starts unclaimed';
  select id into u from public.profiles where school_id = s limit 1;
  insert into public.org_members (org_id, user_id, role) values (o, u, 'owner');
  assert not (select unclaimed from public.orgs where id = o), 'claimed once it has an officer';
  assert jsonb_array_length(public.public_site_index()) >= 1, 'site index';
  delete from public.orgs where slug in ('test-kayak-club', 'demo-thing') and school_id = s;
end $$;

-- groups and committees
do $$
declare s uuid; u uuid; v uuid; g uuid; t uuid; p uuid; c uuid;
begin
  select school_id, id into s, u from public.profiles where school_id is not null and onboarded limit 1;
  select id into v from public.profiles where school_id = s and id <> u limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  insert into public.threads (school_id, kind, name, created_by) values (s, 'group', 'movie people', u) returning id into t;
  insert into public.thread_members (thread_id, user_id) values (t, u), (t, v);
  g := public.create_group('Movie People', 'we watch movies', false, t);
  assert (select kind::text from public.threads where id = t) = 'org_channel' and (select org_id from public.threads where id = t) = g, 'chat became #general';
  assert exists (select 1 from public.org_members where org_id = g and user_id = v), 'chat people became members';
  assert (select status::text from public.orgs where id = g) = 'active' and not (select listed from public.orgs where id = g), 'private group, no review';
  insert into public.orgs (school_id, name, slug, status, listed, created_by) values (s, 'Test Parent', 'test-parent', 'active', true, u) returning id into p;
  insert into public.orgs (school_id, name, slug, status, listed, created_by) values (s, 'Test Child', 'test-child', 'active', true, v) returning id into c;
  insert into public.org_members (org_id, user_id, role) values (p, u, 'owner'), (c, v, 'owner');
  perform set_config('request.jwt.claim.sub', v::text, false);
  perform public.request_parent(c, p);
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform public.decide_parent(c, p, true);
  assert (select parent_id from public.orgs where id = c) = p, 'committee linked';
  assert public.is_org_officer(c, u), 'parent officers run committees';
  assert jsonb_array_length(public.org_family(p) -> 'committees') = 1, 'family lists the committee';
  delete from public.orgs where id in (g, p, c);
end $$;

-- where you live: hall spaces, RA-only announcements, switching once a month, May 15 reset
do $$
declare s uuid; u uuid; v uuid; a uuid; b uuid; off uuid; ann uuid; gen uuid; r uuid; ok boolean;
begin
  select school_id, id into s, u from public.profiles where school_id is not null and onboarded limit 1;
  select id into v from public.profiles where school_id = s and id <> u limit 1;
  insert into public.homes (school_id, kind, name) values (s, 'hall', 'Test Hall A') returning id into a;
  insert into public.homes (school_id, kind, name) values (s, 'hall', 'Test Hall B') returning id into b;
  select id into off from public.homes where school_id = s and kind = 'off';
  if off is null then insert into public.homes (school_id, kind, name, areas) values (s, 'off', 'Test Off', array['Uptown', 'Downtown']) returning id into off; end if;
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform public.join_home(a);
  assert (select count(*) from public.threads where home_id = a) = 4, 'hall has three channels and its threads (114)';
  select id into ann from public.threads where home_id = a and ra_only;
  select id into gen from public.threads where home_id = a and name = 'general';
  assert public.is_thread_member(ann, u) and public.is_thread_member(gen, u), 'joined the channels';
  assert (select dorm from public.profiles where id = u) = 'Test Hall A', 'dorm on profile';
  insert into public.messages (thread_id, sender_id, kind, body) values (gen, u, 'text', 'anyone have a vacuum');
  ok := false;
  begin insert into public.messages (thread_id, sender_id, kind, body) values (ann, u, 'text', 'hi'); exception when others then ok := true; end;
  assert ok, 'only RAs post announcements';
  perform public.request_ra(u::text || '/ra.jpg');
  perform set_config('request.jwt.claim.sub', v::text, false);
  ok := false;
  begin perform public.ra_requests(); exception when others then ok := true; end;
  if not public.is_admin() then assert ok, 'ra requests are admin only'; end if;
  select id into r from public.home_ras where user_id = u and home_id = a;
  update public.home_ras set status = 'verified', decided_at = now() where id = r;
  insert into public.messages (thread_id, sender_id, kind, body) values (ann, u, 'text', 'room checks thursday');
  perform set_config('request.jwt.claim.sub', u::text, false);
  assert (public.homes_list() -> 'mine' ->> 'i_am_ra')::boolean, 'shows as RA';
  perform public.join_home(b);
  assert not public.is_thread_member(gen, u), 'left the old hall';
  assert not exists (select 1 from public.home_ras where user_id = u), 'RA status stays with the hall';
  ok := false;
  begin perform public.join_home(a); exception when others then ok := true; end;
  assert ok, 'switch once a month';
  update public.profiles set home_switched_at = now() - interval '31 days' where id = u;
  perform public.join_home(off, (select areas[1] from public.homes where id = off));
  assert (select area from public.home_members where user_id = u) is not null, 'home area set';
  ok := false;
  begin perform public.guard_class_space(gen); exception when others then ok := true; end;
  assert ok, 'spaces are not ordinary groups';
  perform public.reset_homes();
  assert not exists (select 1 from public.home_members), 'reset empties spaces';
  assert not exists (select 1 from public.messages where thread_id = gen), 'reset clears history';
  delete from public.homes where id in (a, b) or name = 'Test Off';
end $$;

-- instagram handles
do $$
declare u uuid; ok boolean := false;
begin
  select id into u from public.profiles limit 1;
  update public.profiles set instagram = 'rpi.outing_club' where id = u;
  begin update public.profiles set instagram = 'not a handle!' where id = u; exception when others then ok := true; end;
  assert ok, 'bad handles rejected';
  assert (select instagram from public.profile_cards where id = u) = 'rpi.outing_club', 'handle on profile card';
  update public.profiles set instagram = null where id = u;
end $$;

-- passport and leaderboards
do $$
declare s uuid; u uuid; p1 uuid; p2 uuid; j jsonb;
begin
  select school_id, id into s, u from public.profiles where school_id is not null and onboarded limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  insert into public.places (school_id, name, category) values (s, 'Test Diner', 'food') returning id into p1;
  insert into public.places (school_id, name, category) values (s, 'Test Park', 'outdoors') returning id into p2;
  insert into public.place_likes (place_id, user_id) values (p2, u);
  perform public.place_check_in(p1, 'got pancakes');
  j := public.passport();
  assert exists (select 1 from jsonb_array_elements(j -> 'been') b where (b ->> 'id')::uuid = p1 and b ->> 'activity' = 'got pancakes'), 'visit on passport';
  assert exists (select 1 from jsonb_array_elements(j -> 'want') w where (w ->> 'id')::uuid = p2), 'saved place is want-to-go';
  assert (j ->> 'semester')::int >= 1, 'counts this semester';
  j := public.passport_board();
  assert exists (select 1 from jsonb_array_elements(j -> 'students') x where (x ->> 'id')::uuid = u), 'on the leaderboard';
  assert public.semester_start('2026-12-02'::timestamptz) = '2026-08-15'::timestamptz and public.semester_start('2027-03-01'::timestamptz) = '2027-01-01'::timestamptz, 'semesters';
  delete from public.visits where place_id in (p1, p2);
  delete from public.places where id in (p1, p2);
end $$;

-- making a club that's on the Union's list takes over the listing
do $$
declare s uuid; u uuid; o uuid; got uuid;
begin
  select school_id, id into s, u from public.profiles where school_id is not null and verified limit 1;
  if u is null then return; end if;
  perform set_config('request.jwt.claim.sub', u::text, false);
  insert into public.orgs (school_id, name, slug, initials, category, kind, join_policy, listed, status, unclaimed)
  values (s, 'Underwater Basket Society', 'underwater-basket-society', 'UB', 'interest', 'club', 'open', true, 'active', true) returning id into o;
  -- a listed club isn't taken over by typing its name: it's asked for (migration 350)
  begin perform public.create_org('underwater basket society', 'we weave', my_proof => 'link'); assert false, 'should be refused'; exception when raise_exception then assert sqlerrm like '%already listed%', sqlerrm; end;
  assert (select unclaimed from public.orgs where id = o), 'still unclaimed';
  delete from public.orgs where id = o;
end $$;

-- posting extras: reward tasks, no self-marking paid, paying from your balance, club money, invites
do $$
declare s uuid; u uuid; v uuid; t uuid; t2 uuid; o uuid; e uuid; ok boolean := false;
begin
  select school_id, id into s, u from public.profiles where school_id is not null and onboarded and role = 'student' limit 1;  -- not the alum graduated above
  select id into v from public.profiles where school_id = s and id <> u limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  set local role authenticated;
  insert into public.tasks (school_id, poster_id, title, pay_cents, reward_text, long_term, anywhere) values (s, u, 'help me move a couch', 0, 'pizza', false, true) returning id into t;
  insert into public.tasks (school_id, poster_id, title, pay_cents, paid_held, anywhere) values (s, u, 'grab my package', 1500, true, true) returning id into t2;
  reset role;
  assert (select paid_held from public.tasks where id = t), 'reward task is ready right away';
  assert not (select paid_held from public.tasks where id = t2), 'nobody marks their own task paid';
  begin insert into public.tasks (school_id, poster_id, title, pay_cents) values (s, u, 'no pay no reward', 0); exception when others then ok := true; end;
  assert ok, 'a task needs money or a reward';
  insert into public.ledger_entries (user_id, amount_cents, kind, note) values (u, 3000, 'adjustment', 'test credit');
  perform public.hold_task_from_balance(t2);
  assert (select paid_held and paid_from_balance from public.tasks where id = t2), 'held from balance';
  perform public.cancel_task(t2);
  assert (select sum(amount_cents) from public.ledger_entries where user_id = u and task_id = t2) = 0, 'refunded on cancel';
  select org_id into o from public.org_members where user_id = u and role in ('owner', 'officer') limit 1;
  if o is not null then
    perform public.set_org_money(o, array['tickets', 'dues'], 'union', 2500, 'semester');
    assert (select money_on and dues_cents = 2500 from public.orgs where id = o), 'money on';
  end if;
  insert into public.events (school_id, host_user_id, created_by, title, starts_at, visibility) values (s, u, u, 'secret dinner', now() + interval '2 days', 'invite') returning id into e;
  assert public.invite_to_event(e, array[v]) = 1, 'invited';
  assert exists (select 1 from public.event_rsvps where event_id = e and user_id = v), 'invitee can see it';
  delete from public.events where id = e;
  delete from public.ledger_entries where user_id = u and (task_id in (t, t2) or note = 'test credit');
  delete from public.tasks where id in (t, t2);
end $$;

-- the profile preview's "in common" data
do $$
declare u uuid; v uuid; j jsonb;
begin
  select id into u from public.profiles where onboarded limit 1;
  select id into v from public.profiles where id <> u and school_id = (select school_id from public.profiles where id = u) limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  j := public.profile_peek(v);
  assert j ? 'friends' and j ? 'orgs' and j ? 'events' and j ? 'positions', 'peek has its parts';
end $$;

-- bucket list
do $$
declare u uuid; j jsonb;
begin
  select id into u from public.profiles where onboarded limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  insert into public.bucket_items (user_id, label) values (u, 'go skydiving');
  update public.bucket_items set done_at = now() where user_id = u and label = 'go skydiving';
  j := public.bucket_ideas();
  assert jsonb_typeof(j) = 'array', 'ideas list';
  delete from public.bucket_items where user_id = u;
end $$;

-- a club name that's close to a listing finds it, and picking it takes it over
do $$
declare s uuid; u uuid; o uuid; got uuid;
begin
  assert public.club_name_score('RPI Chess', 'Chess Club at RPI') >= 0.75, 'chess matches';
  assert public.club_name_score('SWE', 'Society of Women Engineers') >= 0.75, 'acronym matches';
  assert public.club_name_score('Chess Club', 'Rowing Club') < 0.5, 'different clubs dont';
  select school_id, id into s, u from public.profiles where school_id is not null and verified limit 1;
  if u is null then return; end if;
  perform set_config('request.jwt.claim.sub', u::text, false);
  insert into public.orgs (school_id, name, slug, initials, category, kind, join_policy, listed, status, unclaimed)
  values (s, 'Origami Folding Society of RPI', 'origami-folding-society-of-rpi', 'OF', 'interest', 'club', 'open', true, 'active', true) returning id into o;
  assert exists (select 1 from public.listing_matches('origami folding') where id = o), 'found as a match';
  got := public.create_org('Paper Planes', 'we fold', my_proof => 'link');
  assert got <> o and (select unclaimed from public.orgs where id = o), 'a new club is its own page';
  delete from public.orgs where id = o;
end $$;

-- insights run for an admin and for an officer
do $$
declare a uuid; o uuid; j jsonb;
begin
  select user_id into a from public.admins limit 1;
  if a is null then select id into a from public.profiles where onboarded limit 1; insert into public.admins values (a) on conflict do nothing; end if;
  perform set_config('request.jwt.claim.sub', a::text, false);
  insert into public.analytics_events (user_id, name, screen, session, props) values (a, 'screen', '/campus', 's1', '{}'), (a, 'error', '/x', 's1', '{"message":"boom"}');
  j := public.analytics_overview(7, null);
  assert (j ->> 'people')::int >= 1, 'counts people';
  assert jsonb_array_length(j -> 'features') >= 1, 'features';
  j := public.errors_overview(14);
  assert jsonb_array_length(j -> 'errors') >= 1, 'errors grouped';
  perform public.set_error_status(md5('boom'), true, 'fixed in build 2');
  j := public.errors_overview(14);
  assert (j -> 'errors' -> 0 ->> 'status') = 'fixed', 'marked fixed';
  select org_id into o from public.org_members where user_id = a and role in ('owner', 'officer') limit 1;
  if o is null then select id into o from public.orgs limit 1; end if;
  j := public.org_insights(o);
  assert j ? 'members' and j ? 'growth' and j ? 'by_day', 'org insights';
  delete from public.analytics_events where user_id = a and session = 's1';
  delete from public.error_status;
end $$;

-- projects link orgs, members of a linked org can join, messages can be pinned
do $$
declare u uuid; v uuid; o uuid; t uuid; m uuid; j jsonb;
begin
  select m1.user_id, m1.org_id into u, o from public.org_members m1 where m1.status = 'active' limit 1;
  select m2.user_id into v from public.org_members m2 where m2.org_id = o and m2.user_id <> u and m2.status = 'active' limit 1;
  if v is null then return; end if;
  perform set_config('request.jwt.claim.sub', u::text, false);
  t := public.create_project('launch week', '{}', array[o]);
  j := public.org_projects(o);
  assert exists (select 1 from jsonb_array_elements(j) x where (x ->> 'id')::uuid = t), 'listed in the org';
  perform set_config('request.jwt.claim.sub', v::text, false);
  perform public.join_project(t);
  assert public.is_thread_member(t, v), 'joined from the org';
  insert into public.messages (thread_id, sender_id, body) values (t, v, 'plan doc') returning id into m;
  perform public.pin_message(m, true);
  assert (select pinned_at is not null from public.messages where id = m), 'pinned';
  delete from public.threads where id = t;
end $$;

-- incoming students: a let-in admitted student lands in their class only; a current student can guide
do $$
declare s uuid; g uuid; yr int := public.incoming_year(); j jsonb; nu uuid := '00000000-0000-4000-9999-000000000001';
begin
  select school_id, id into s, g from public.profiles where school_id is not null and onboarded and not incoming and (class_year is null or class_year < yr) limit 1;
  insert into public.incoming_requests (school_id, email, full_name, class_year, status) values (s, 'kid@gmail.com', 'Kid Test', yr, 'ok');
  insert into public.review_accounts (email, school_id) values ('kid@gmail.com', s) on conflict do nothing;
  insert into auth.users (id, email) values (nu, 'kid@gmail.com');
  assert (select incoming and class_year = yr from public.profiles where id = nu), 'starts incoming';
  perform set_config('request.jwt.claim.sub', nu::text, false);
  assert public.my_school() is null, 'sees no school yet';
  assert exists (select 1 from public.thread_members m join public.threads t on t.id = m.thread_id where m.user_id = nu and t.class_channel = 'ask-upperclassmen'), 'in #ask';
  perform set_config('request.jwt.claim.sub', g::text, false);
  perform public.join_as_guide();
  j := public.incoming_space();
  assert (j ->> 'guide')::boolean, 'is a guide';
  delete from auth.users where id = nu;
  delete from public.incoming_requests where email = 'kid@gmail.com';
  delete from public.review_accounts where email = 'kid@gmail.com';
end $$;

-- every event gets a share code; opening a shared link is counted once per visitor and credited to the sharer
do $$
declare e uuid; code text; h uuid; s uuid; j jsonb;
begin
  select id, share_code, created_by into e, code, h from public.events where visibility = 'campus' and created_by is not null limit 1;
  if e is null then return; end if;
  assert length(code) = 8, 'has a short code';
  assert public.event_by_key(code) = e and public.event_by_key(e::text) = e, 'found by code or id';
  select id into s from public.profiles where ref_code is not null and id <> h limit 1;
  perform public.log_share_open(code, 'event', (select ref_code from public.profiles where id = s), 'visitor-1');
  perform public.log_share_open(code, 'event', null, 'visitor-1');
  perform set_config('request.jwt.claim.sub', h::text, false);
  j := public.event_share_stats(e);
  assert (j ->> 'opens')::int = 1, 'same visitor counts once';
  delete from public.share_opens where event_id = e;
end $$;

-- activities: save one, it lands on your "to go" list; tap went and it's ticked off and off the list; nudges and snoozes
do $$
declare u uuid; pl uuid; a uuid; j jsonb; v uuid;
begin
  select p.id into u from public.profiles p where p.school_id is not null and p.onboarded and not p.incoming and p.role = 'student' limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  insert into public.places (school_id, name, category, tags) values (public.my_school(), 'Test Crag', 'fitness', array['gym']) returning id into pl;
  insert into public.place_acts (place_id, label) values (pl, 'boulder') returning id into a;
  perform public.save_activity(a, true);
  j := public.activities_list();
  assert (select (x ->> 'saved')::boolean from jsonb_array_elements(j) x where x ->> 'id' = a::text), 'saved';
  assert exists (select 1 from jsonb_array_elements(public.passport() -> 'want') w where w ->> 'id' = pl::text), 'on to-go list';
  update public.bucket_items set created_at = now() - interval '3 days' where act_id = a;
  update public.place_likes set created_at = now() - interval '3 days' where place_id = pl and user_id = u;
  assert exists (select 1 from jsonb_array_elements(public.went_nudges()) n where n ->> 'id' = pl::text), 'nudged';
  perform public.went_later(pl, false);
  assert not exists (select 1 from jsonb_array_elements(public.went_nudges()) n where n ->> 'id' = pl::text), 'snoozed';
  v := public.place_check_in(pl, 'boulder');
  assert (select done_at is not null from public.bucket_items where act_id = a and user_id = u), 'ticked off';
  assert not exists (select 1 from jsonb_array_elements(public.passport() -> 'want') w where w ->> 'id' = pl::text), 'off to-go list';
  j := public.activities_list();
  assert (select (x ->> 'done')::boolean from jsonb_array_elements(j) x where x ->> 'id' = a::text), 'done';
  perform public.set_visit_photo(v, 'visits/x.jpg');
  assert (select (x -> 'cover' ->> 'path') = 'visits/x.jpg' from jsonb_array_elements(public.local_places()) x where x ->> 'id' = pl::text), 'photo is the cover';
  delete from public.visits where place_id = pl;
  delete from public.places where id = pl;
end $$;

-- the list: save a place, cross it off (stamps the passport), keep / match; quests: mark a stop, it ranks
do $$
declare u uuid; pl uuid; i uuid; q uuid; j jsonb;
begin
  select p.id into u from public.profiles p where p.school_id is not null and p.onboarded and not p.incoming and p.role = 'student' limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  insert into public.places (school_id, name, category, tags) values (public.my_school(), 'Test Slice', 'food', array['pizza']) returning id into pl;
  perform public.like_place(pl, true);
  select id into i from public.bucket_items where user_id = u and place_id = pl;
  assert i is not null, 'saved place is on the list';
  assert exists (select 1 from jsonb_array_elements(public.my_list()) x where x ->> 'id' = i::text and x ->> 'kind' = 'place'), 'my_list shows it';
  assert jsonb_array_length(public.list_match('test slice pizza')) >= 1, 'typing finds the place';
  perform public.list_cross(i, true);
  assert (select done_at is not null from public.bucket_items where id = i), 'crossed off';
  assert exists (select 1 from public.visits where place_id = pl and author_id = u), 'stamped';
  insert into public.quests (school_id, slug, title, verb) values (public.my_school(), 'test-q', 'test quest', 'rate') returning id into q;
  insert into public.quest_stops (quest_id, place_id) values (q, pl);
  update public.places set lat = 42.73, lng = -73.68 where id = pl;
  assert not (public.quest_mark(q, pl, 8, 'good', 42.80, -73.68) ->> 'here')::boolean, 'far away does not count';
  assert (public.quest_mark(q, pl, 8, 'good', 42.7301, -73.6801) ->> 'here')::boolean, 'at the place counts';
  j := public.quest_detail(q);
  assert (j -> 'ranking' -> 0 ->> 'avg')::numeric = 8, 'ranked';
  assert (j ->> 'me')::int = 1 and (j ->> 'joined')::boolean, 'joined and counted';
  perform public.quest_pick(q, pl);
  assert (public.quest_detail(q) ->> 'my_pick') = pl::text, 'picked a favorite';
  delete from public.quests where id = q;
  delete from public.visits where place_id = pl;
  delete from public.places where id = pl;
end $$;

-- small groups for an event: joining starts a chat, marks you going, and shows who's in it
do $$
declare u uuid; e uuid; t uuid; j jsonb;
begin
  select p.id into u from public.profiles p where p.school_id is not null and p.onboarded and not p.incoming and p.role = 'student' limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  select id into e from public.events where school_id = public.my_school() and starts_at > now() limit 1;
  if e is null then return; end if;
  t := public.join_event_pod(e);
  assert t = public.join_event_pod(e), 'joining twice is the same group';
  j := public.event_pod(e);
  assert (j ->> 'thread_id')::uuid = t and jsonb_array_length(j -> 'members') = 1, 'in the group';
  assert (select status = 'going' from public.event_rsvps where event_id = e and user_id = u), 'going';
  perform public.leave_event_pod(e);
  assert (public.event_pod(e) ->> 'thread_id') is null, 'left';
  delete from public.threads where id = t;
end $$;

-- feed rules: seen items, a task's rough timing and coming down, and the reach gate on a small campus
do $$
declare u uuid; t uuid; j jsonb; x timestamptz;
begin
  select p.id into u from public.profiles p where p.school_id is not null and p.onboarded and not p.incoming and p.role = 'student' limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform public.mark_seen(array['post:abc123', 'post:abc123', 'x']);
  assert public.my_seen() @> array['post:abc123'] and not public.my_seen() @> array['x'], 'seen once, junk ignored';
  j := public.feed_gate();
  assert not (j ->> 'on')::boolean and jsonb_array_length(j -> 'wide') = 0, 'a small campus shows everything to everyone';
  insert into public.tasks (school_id, poster_id, title, pay_cents, when_hint, paid_held) values (public.my_school(), u, 'carry a box for me', 1000, 'tonight', true) returning id into t;
  select expires_at into x from public.tasks where id = t;
  assert x > now() and x < now() + interval '28 hours', 'tonight ends tonight';
  assert public.extend_task(t, 'week') > now() + interval '6 days', 'more time';
  update public.tasks set expires_at = now() - interval '1 minute' where id = t;
  perform public.tasks_tick();
  assert (select status = 'cancelled' and expired from public.tasks where id = t), 'unclaimed and past its time: it comes down';
  delete from public.tasks where id = t;
  delete from public.feed_seen where user_id = u;
end $$;

-- automod: blocked words and paid rides never save; borderline things save and reach the queue; ordinary text is left alone
do $$
declare u uuid; t uuid; ok boolean;
begin
  assert public.automod_check('task', 'grab my Chipotle from the Union') = '', 'ordinary task';
  assert public.automod_check('task', 'help me move a couch, pick up the keys at the desk') = '', 'pick up is fine';
  assert public.automod_check('post', 'carpool to the ski trip, split gas') = '', 'a carpool post is fine';
  assert public.automod_check('task', 'pick me up a coffee from the union') = '', 'an errand, not a ride';
  assert public.automod_check('task', 'need a ride to the airport friday') like 'block:%', 'paid ride';
  assert public.automod_check('task', 'can someone dr1ve me to albany') like 'block:%', 'paid ride, disguised';
  assert public.automod_check('task', 'write my essay for comm intensive') like 'block:%', 'schoolwork';
  assert public.automod_check('task', 'proofread my essay') = '', 'proofreading is fine';
  assert public.automod_check('post', 'selling a fake id') like 'block:%', 'fake id';
  assert public.automod_check('post', 'he is such a loser') like 'review:%', 'goes to review';
  assert public.automod_check('post', 'classic movie night') = '' and public.automod_check('post', 'assassin game signups') = '', 'no false alarm inside words';
  select p.id into u from public.profiles p where p.school_id is not null and p.onboarded and not p.incoming and p.role = 'student' limit 1;
  perform set_config('request.jwt.claim.sub', u::text, false);
  begin
    insert into public.tasks (school_id, poster_id, title, pay_cents, paid_held) values (public.my_school(), u, 'drive me to the airport', 2000, true);
    ok := false;
  exception when others then ok := true; end;
  assert ok, 'a paid ride is refused';
  insert into public.tasks (school_id, poster_id, title, details, pay_cents, paid_held) values (public.my_school(), u, 'carry a box', 'venmo me first', 1000, true) returning id into t;
  assert exists (select 1 from public.reports where target_id = t and reporter_id is null and details like 'automod%'), 'queued for a look';
  delete from public.reports where target_id = t;
  delete from public.tasks where id = t;
end $$;

-- message requests: a stranger's first message is a request with a cap; answering accepts it; friends go straight through
do $$
declare a uuid; b uuid; t uuid; ok boolean;
begin
  select p.id into a from public.profiles p where p.school_id is not null and p.onboarded and not p.incoming and p.role = 'student' order by p.created_at limit 1;
  select p.id into b from public.profiles p where p.school_id = (select school_id from public.profiles where id = a) and p.id <> a and p.onboarded and not p.incoming and p.role = 'student'
     and not public.knows(a, p.id) and not public.is_blocked_between(a, p.id)
     and not exists (select 1 from public.thread_members x join public.thread_members y on y.thread_id = x.thread_id join public.threads th on th.id = x.thread_id and th.kind = 'dm' where x.user_id = a and y.user_id = p.id) limit 1;
  if b is null then return; end if;
  perform set_config('request.jwt.claim.sub', a::text, false);
  t := public.start_dm(b);
  assert (select request from public.thread_members where thread_id = t and user_id = b), 'a stranger lands in requests';
  assert not (select request from public.thread_members where thread_id = t and user_id = a), 'the sender sees it as a chat';
  insert into public.messages (thread_id, sender_id, body) values (t, a, 'hi'), (t, a, 'are you selling the bike'), (t, a, 'hello?');
  begin insert into public.messages (thread_id, sender_id, body) values (t, a, 'one more'); ok := false; exception when others then ok := true; end;
  assert ok, 'three messages until they answer';
  perform set_config('request.jwt.claim.sub', b::text, false);
  insert into public.messages (thread_id, sender_id, body) values (t, b, 'yes still have it');
  assert not (select request from public.thread_members where thread_id = t and user_id = b), 'answering accepts';
  perform set_config('request.jwt.claim.sub', a::text, false);
  insert into public.messages (thread_id, sender_id, body) values (t, a, 'great');
  delete from public.threads where id = t;
end $$;

-- how was it: asked once about an event you went to; the host sees totals
do $$
declare u uuid; h uuid; e uuid; j jsonb;
begin
  select p.id into u from public.profiles p where p.school_id is not null and p.onboarded and not p.incoming and p.role = 'student' order by p.created_at limit 1;
  select p.id into h from public.profiles p where p.school_id = (select school_id from public.profiles where id = u) and p.id <> u limit 1;
  if h is null then return; end if;
  insert into public.events (school_id, host_user_id, title, starts_at, ends_at, visibility) values ((select school_id from public.profiles where id = u), h, 'a thing that happened', now() - interval '5 hours', now() - interval '3 hours', 'invite') returning id into e;
  insert into public.event_rsvps (event_id, user_id, status) values (e, u, 'going');
  perform set_config('request.jwt.claim.sub', u::text, false);
  assert (public.event_to_rate() ->> 'id')::uuid = e, 'asked about the event you went to';
  perform public.rate_event(e, 3);
  assert public.event_to_rate() is null or (public.event_to_rate() ->> 'id')::uuid <> e, 'asked once';
  assert public.is_admin() or public.event_feedback_totals(e) is null, 'not the host: no totals';
  perform set_config('request.jwt.claim.sub', h::text, false);
  assert (public.event_feedback_totals(e) ->> 'loved')::int = 1, 'the host sees totals';
  delete from public.events where id = e;
end $$;

-- moderators: the mod tools, for their own school only; an admin makes and removes them
do $$
declare ad uuid; m uuid; other uuid; rid uuid; ok boolean; n int; s1 uuid; s2 uuid;
begin
  select user_id into ad from public.admins limit 1;
  if ad is null then return; end if;
  select school_id into s1 from public.profiles where id = ad;
  select p.id into m from public.profiles p where p.school_id = s1 and p.onboarded and not public.is_admin(p.id) limit 1;
  select p.id into other from public.profiles p where p.school_id is not null and p.school_id <> s1 limit 1;
  if m is null then return; end if;
  perform set_config('request.jwt.claim.sub', m::text, false);
  assert public.my_role() is null, 'nobody special yet';
  begin perform public.mod_queue(); ok := false; exception when others then ok := true; end;
  assert ok, 'the queue is closed to everyone else';
  begin perform public.admin_set_mod(m::text, true); ok := false; exception when others then ok := true; end;
  assert ok, 'only an admin makes mods';
  perform set_config('request.jwt.claim.sub', ad::text, false);
  perform public.admin_set_mod(m::text, true);
  assert (public.admin_team() -> 'mods') @> jsonb_build_array(jsonb_build_object('id', m)), 'the team lists the new mod';
  perform set_config('request.jwt.claim.sub', m::text, false);
  assert public.my_role() = 'mod', 'now a mod';
  begin perform public.admin_team(); perform public.admin_view_school(null); ok := false; exception when others then ok := true; end;
  assert ok, 'a mod is not an admin';
  -- a report from another school never reaches them
  if other is not null then
    insert into public.reports (reporter_id, target_type, target_id, reason) values (other, 'profile', other, 'spam') returning id into rid;
    select count(*) into n from public.mod_queue() q where q.id = rid;
    assert n = 0, 'another school''s report stays out of a mod''s queue';
    begin perform public.mod_resolve(rid, 'dismiss'); ok := false; exception when others then ok := true; end;
    assert ok, 'and can''t be resolved by them';
    delete from public.reports where id = rid;
  end if;
  -- their own school's does, but they can't suspend an admin
  insert into public.reports (reporter_id, target_type, target_id, reason) values (m, 'profile', ad, 'spam') returning id into rid;
  select count(*) into n from public.mod_queue() q where q.id = rid;
  assert n = 1, 'their school''s report is in the queue';
  begin perform public.mod_resolve(rid, 'suspend'); ok := false; exception when others then ok := true; end;
  assert ok, 'a mod can''t suspend an admin';
  assert (select suspended_at from public.profiles where id = ad) is null, 'the admin is untouched';
  perform public.mod_resolve(rid, 'dismiss');
  begin perform public.delete_my_account(); ok := false; exception when others then ok := true; end;
  assert ok, 'a mod hands the role off before deleting';
  perform set_config('request.jwt.claim.sub', ad::text, false);
  perform public.admin_set_mod(m::text, false);
  delete from public.profile_flags where user_id = ad;
  perform set_config('request.jwt.claim.sub', m::text, false);
  assert public.my_role() is null, 'and it comes off again';
  assert public.export_my_data() -> 'profile' ->> 'id' = m::text, 'your data comes back as one file';
end $$;

-- news access can be taken from an official org and given back
do $$
declare ad uuid; o uuid; j jsonb;
begin
  select user_id into ad from public.admins limit 1;
  if ad is null then return; end if;
  select id into o from public.orgs where kind = 'official' and status = 'active' and school_id = (select school_id from public.profiles where id = ad) limit 1;
  if o is null then return; end if;
  perform set_config('request.jwt.claim.sub', ad::text, false);
  perform public.revoke_news(o);
  j := public.mod_news();
  assert not (j -> 'have') @> jsonb_build_array(jsonb_build_object('id', o)), 'it leaves the list of who can post';
  assert (j -> 'off') @> jsonb_build_array(jsonb_build_object('id', o)), 'and shows as switched off';
  perform public.restore_news(o);
  assert (public.mod_news() -> 'have') @> jsonb_build_array(jsonb_build_object('id', o)), 'and comes back';
end $$;
