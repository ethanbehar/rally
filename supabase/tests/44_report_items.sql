-- Reports name the item. Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('rally.bypass', 'on', false);
update public.profiles set avatar_path = 'c.jpg' where id = '00000000-0000-0000-0000-00000000000c';
select set_config('rally.bypass', '', false);
insert into public.shoutouts (id, school_id, from_id, to_name, body) select '00000000-0000-0000-0000-00000000500a', school_id, id, 'the night janitor', 'thank you for everything' from public.profiles where id = '00000000-0000-0000-0000-00000000000c';
-- three people report the shoutout
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated; select public.report('shoutout', '00000000-0000-0000-0000-00000000500a', 'other', null); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated; select public.report('shoutout', '00000000-0000-0000-0000-00000000500a', 'other', null); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000d'); set role authenticated; select public.report('shoutout', '00000000-0000-0000-0000-00000000500a', 'other', null); reset role;
do $$ begin
  if not (select removed from public.shoutouts where id = '00000000-0000-0000-0000-00000000500a') then raise exception 'three reports should hide the shoutout'; end if;
  if (select avatar_path from public.profiles where id = '00000000-0000-0000-0000-00000000000c') is null then raise exception 'the author''s photo was blanked'; end if;
end $$;
-- the team's queue names it, its author and where it is
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ declare r record; begin
  select * into r from public.mod_queue() limit 1;
  if r.target_type <> 'shoutout' or r.summary not like 'shoutout to the night janitor%' or r.owner_name <> 'Maya Smith' or r.link <> '/shoutouts' then raise exception 'queue row: %', r; end if;
  perform public.mod_resolve(r.id, 'hide', null);
end $$;
reset role;
do $$ begin if exists (select 1 from public.reports where status = 'open') then raise exception 'reports should be closed'; end if; end $$;
select 'report items: PASSED';
