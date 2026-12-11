-- analytics_schools (287): every school side by side for admins; refuses moderators and students.
-- Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('rally.bypass', 'on', false);
insert into public.events (id, school_id, title, starts_at, visibility, status, created_by, host_user_id)
  select '00000000-0000-0000-0000-0000000e0287', school_id, 'trivia', now() - interval '3 hours', 'campus', 'scheduled', id, id from public.profiles where id = '00000000-0000-0000-0000-00000000000d';
insert into public.event_rsvps (event_id, user_id, status) values ('00000000-0000-0000-0000-0000000e0287', '00000000-0000-0000-0000-00000000000b', 'going');
insert into public.analytics_events (user_id, school_id, name, props) select id, school_id, 'open', '{}'::jsonb from public.profiles where id in ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c');
select set_config('rally.bypass', 'off', false);
create temp table got (j jsonb); grant all on got to authenticated;
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into got select public.analytics_schools(30);
reset role;
do $$ declare j jsonb := (select j from got); s jsonb; begin
  select x into s from jsonb_array_elements(j) x where (x ->> 'id')::uuid = (select school_id from public.profiles where id = '00000000-0000-0000-0000-00000000000b');
  if s is null then raise exception 'school missing: %', j; end if;
  if (s ->> 'active')::int < 2 then raise exception 'active not counted: %', s; end if;
  if (s ->> 'events')::int < 1 or (s ->> 'going')::int < 1 then raise exception 'events not counted: %', s; end if;
end $$;
select public.test_as('00000000-0000-0000-0000-00000000000e'); set role authenticated;
do $$ begin perform public.analytics_schools(30); raise exception 'should have refused'; exception when others then if sqlerrm not like '%admins only%' then raise; end if; end $$;
reset role;
select 'analytics schools: PASSED';
