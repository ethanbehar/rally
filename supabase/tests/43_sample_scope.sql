-- Sample content stays on the hidden sample campus. Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
-- the hidden sample school with six sample accounts, the way migration 119 makes it
insert into public.schools (name, short_name, email_domains, hidden) values ('Rally University', 'Rally U', '{rally-demo.invalid}', true) on conflict do nothing;
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000d000' || n)::uuid, 'demo.s' || n || '@rally-demo.invalid' from generate_series(1, 6) n on conflict do nothing;
select set_config('rally.bypass', 'on', false);
update public.profiles set school_id = (select id from public.schools where hidden), school_email = 'demo.s' || right(id::text, 1) || '@rally-demo.invalid', full_name = 'Sample ' || right(id::text, 1), onboarded = true
 where id::text like '00000000-0000-0000-0000-0000000d000%';
select set_config('rally.bypass', '', false);
select public.demo_thrive();
-- a (Jamie, on the team, at RPI) now has sample friends; b (Ava, a regular RPI student) has none
do $$ begin
  if not exists (select 1 from public.friendships f join public.profiles p on p.id = f.requester_id where p.school_email like 'demo.%' and f.addressee_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'the fill should have made sample friends for the team'; end if;
  if exists (select 1 from public.friendships f join public.profiles p on p.id in (f.requester_id, f.addressee_id) where p.school_email like 'demo.%' and '00000000-0000-0000-0000-00000000000b' in (f.requester_id, f.addressee_id)) then raise exception 'a regular student got sample friends'; end if;
end $$;
-- every sample row the fill made is at the hidden school
do $$ declare rpi uuid := (select id from public.schools where short_name = 'RPI'); begin
  if exists (select 1 from public.plans where school_id = rpi) or exists (select 1 from public.threads where school_id = rpi and created_by::text like '00000000-0000-0000-0000-0000000d%')
     or exists (select 1 from public.shoutouts where school_id = rpi) or exists (select 1 from public.borrows where school_id = rpi) or exists (select 1 from public.traditions where school_id = rpi)
     or exists (select 1 from public.moments where school_id = rpi) or exists (select 1 from public.campus_goals where school_id = rpi) or exists (select 1 from public.regular_spots where school_id = rpi)
     or exists (select 1 from public.drawings where school_id = rpi) then raise exception 'sample content landed at RPI'; end if;
end $$;
-- what each of them sees while on RPI
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ begin
  if jsonb_array_length(public.plans_mine()) <> 0 then raise exception 'RPI student sees sample plans'; end if;
  if jsonb_array_length(public.shoutouts_list()) <> 0 or jsonb_array_length(public.borrows_list()) <> 0 or jsonb_array_length(public.traditions_list()) <> 0 then raise exception 'RPI student sees sample campus life'; end if;
  if jsonb_array_length(public.moments_list()) <> 0 or jsonb_array_length(public.goals_list()) <> 0 then raise exception 'RPI student sees sample albums or goals'; end if;
  if public.keep_to_school() is not null then raise exception 'regular student lists should not be filtered'; end if;
end $$;
reset role;
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ begin
  if jsonb_array_length(public.plans_mine()) <> 0 then raise exception 'team sees sample plans on RPI'; end if;
  if public.keep_to_school() is distinct from (select id from public.schools where short_name = 'RPI') then raise exception 'team lists should keep to RPI, without a two-step session'; end if;
end $$;
reset role;
-- a new RPI student gets no sample notifications
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a8', 'fresh@rpi.edu');
select public.test_as('00000000-0000-0000-0000-0000000000a8'); set role authenticated; update public.profiles set onboarded = true where id = auth.uid(); reset role;
do $$ begin if exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000a8' and sample) then raise exception 'new RPI student got sample notifications'; end if; end $$;
select 'sample scope: PASSED';
