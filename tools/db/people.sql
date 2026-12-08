-- A few signed-up students at RPI (and one at the hidden sample school) to test with. Run after run.sh:
--   psql -h localhost -p 5433 -U postgres -d rally_test -f tools/db/people.sql
-- Ids end in a, b, c, d, e (RPI) and f (Rally University). a, b and c are friends and share a group chat (…0c1).
insert into public.schools (name, short_name, email_domains, city, lat, lng) values ('Rensselaer Polytechnic Institute', 'RPI', '{rpi.edu}', 'Troy, NY', 42.7302, -73.6788) on conflict do nothing;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'riveja@rpi.edu'), ('00000000-0000-0000-0000-00000000000b', 'patela@rpi.edu'),
  ('00000000-0000-0000-0000-00000000000c', 'smithm@rpi.edu'), ('00000000-0000-0000-0000-00000000000d', 'leej@rpi.edu'),
  ('00000000-0000-0000-0000-00000000000e', 'parka@rpi.edu') on conflict do nothing;
create or replace function public.test_as(uid uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', uid::text, false); perform set_config('request.jwt.claim.role', 'authenticated', false); end $$;
select set_config('rally.bypass', 'on', false);
update public.profiles p set full_name = v.n, onboarded = true, class_year = 2027 from (values
  ('00000000-0000-0000-0000-00000000000a'::uuid, 'Jamie Rivera'), ('00000000-0000-0000-0000-00000000000b', 'Ava Patel'), ('00000000-0000-0000-0000-00000000000c', 'Maya Smith'),
  ('00000000-0000-0000-0000-00000000000d', 'Jordan Lee'), ('00000000-0000-0000-0000-00000000000e', 'Alex Park')) v(id, n) where p.id = v.id;
insert into public.friendships (requester_id, addressee_id, status, accepted_at) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'accepted', now()),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c', 'accepted', now()),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'accepted', now()) on conflict do nothing;
insert into public.threads (id, school_id, kind, name, created_by) select '00000000-0000-0000-0000-0000000000c1', school_id, 'group', 'costume crew', id from public.profiles where id = '00000000-0000-0000-0000-00000000000a' on conflict do nothing;
insert into public.thread_members (thread_id, user_id) select '00000000-0000-0000-0000-0000000000c1', id from public.profiles where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c') on conflict do nothing;
select set_config('rally.bypass', '', false);
-- a (Jamie) is on the Rally team. Team functions also need a two-step session: select public.test_admin('<id>')
insert into public.admins (user_id) values ('00000000-0000-0000-0000-00000000000a') on conflict do nothing;
create or replace function public.test_admin(uid uuid) returns void language plpgsql as $$
begin perform public.test_as(uid); perform set_config('request.jwt.claims', '{"aal":"aal2"}', false); end $$;
