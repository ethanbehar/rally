-- Personal rides. Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
update public.profiles set ride = 'rocket' where id = auth.uid();
do $$ begin
  begin update public.profiles set ride = 'jetpack' where id = auth.uid(); raise exception 'a made-up ride was saved'; exception when check_violation then null; end;
  update public.profiles set ride = 'boat' where id = '00000000-0000-0000-0000-00000000000c';
  if found then raise exception 'set someone else''s ride'; end if;
end $$;
reset role;
select public.test_as('00000000-0000-0000-0000-00000000000c'); set role authenticated;
do $$ begin
  if (select ride from public.profile_cards where id = '00000000-0000-0000-0000-00000000000b') <> 'rocket' then raise exception 'friend can''t see the ride'; end if;
  if (select ride from public.profile_cards where id = '00000000-0000-0000-0000-00000000000c') is not null then raise exception 'c''s ride changed'; end if;
end $$;
reset role;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
update public.profiles set ride = null where id = auth.uid();
do $$ begin if (select ride from public.profiles where id = auth.uid()) is not null then raise exception 'clearing failed'; end if; end $$;
reset role;
select 'rides: PASSED';
