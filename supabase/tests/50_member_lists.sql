-- Member lists are locked in the database (284). Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('rally.bypass', 'on', false);
insert into public.orgs (id, school_id, name, slug) select '00000000-0000-0000-0000-0000000a0284', school_id, 'quiet club', 'quiet-club-284' from public.profiles where id = '00000000-0000-0000-0000-00000000000d';
delete from public.org_members where org_id = '00000000-0000-0000-0000-0000000a0284';
insert into public.org_members (org_id, user_id, role, status) values
  ('00000000-0000-0000-0000-0000000a0284', '00000000-0000-0000-0000-00000000000d', 'owner', 'active'),
  ('00000000-0000-0000-0000-0000000a0284', '00000000-0000-0000-0000-00000000000b', 'member', 'active'),
  ('00000000-0000-0000-0000-0000000a0284', '00000000-0000-0000-0000-00000000000c', 'member', 'active'),
  ('00000000-0000-0000-0000-0000000a0284', '00000000-0000-0000-0000-00000000000e', 'member', 'requested');
-- ava (b) keeps her orgs to friends; maya (c) doesn't
update public.profiles set privacy = coalesce(privacy, '{}'::jsonb) || '{"orgs": true}' where id = '00000000-0000-0000-0000-00000000000b';
update public.profiles set privacy = coalesce(privacy, '{}'::jsonb) - 'orgs' where id = '00000000-0000-0000-0000-00000000000c';
select set_config('rally.bypass', 'off', false);
create temp table seen (who text, n int, has_b boolean, cnt int);
grant all on seen to authenticated;
-- alex (e): not a friend, not in it (only asked to join)
select public.test_as('00000000-0000-0000-0000-00000000000e'); set role authenticated;
insert into seen select 'e', count(*) filter (where status = 'active'), bool_or(user_id = '00000000-0000-0000-0000-00000000000b'),
  (select public.member_count(o) from public.orgs o where o.id = '00000000-0000-0000-0000-0000000a0284')
  from public.org_members where org_id = '00000000-0000-0000-0000-0000000a0284';
reset role;
-- jamie (a): ava's friend, not in it
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into seen select 'a', count(*) filter (where status = 'active'), bool_or(user_id = '00000000-0000-0000-0000-00000000000b'), 0 from public.org_members where org_id = '00000000-0000-0000-0000-0000000a0284';
reset role;
-- maya (c): a member sees everyone
select public.test_as('00000000-0000-0000-0000-00000000000c'); set role authenticated;
insert into seen select 'c', count(*) filter (where status = 'active'), bool_or(user_id = '00000000-0000-0000-0000-00000000000b'), 0 from public.org_members where org_id = '00000000-0000-0000-0000-0000000a0284';
reset role;
do $$ declare r record; begin
  select * into r from seen where who = 'e';
  if r.has_b then raise exception 'a stranger outside the org saw someone who keeps orgs to friends'; end if;
  if r.n <> 2 then raise exception 'stranger should see the owner and the public member, saw %', r.n; end if;
  if r.cnt <> 3 then raise exception 'member_count should count every active member, got %', r.cnt; end if;
  select * into r from seen where who = 'a';
  if not r.has_b then raise exception 'a friend should see them'; end if;
  select * into r from seen where who = 'c';
  if not r.has_b or r.n <> 3 then raise exception 'a member should see the whole list'; end if;
end $$;
select 'member lists: PASSED';
