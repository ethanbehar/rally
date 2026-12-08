-- The golden goose egg hunt. Run after tools/db/run.sh and tools/db/people.sql. Raises on any wrong result.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
-- a second school and a student there
insert into public.schools (name, short_name, email_domains) values ('Other U', 'OU', '{other.edu}') on conflict do nothing;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ff', 'x@other.edu') on conflict do nothing;
-- the team (a) makes a hunt with three eggs and turns it on
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select set_config('t.h', public.hunt_save('{"title":"spring egg hunt","prize":"a $50 bookstore card"}')::text, false);
do $$ begin perform public.hunt_set_live(current_setting('t.h')::uuid, true); raise exception 'went live with no eggs'; exception when others then if sqlerrm not like '%three eggs%' then raise; end if; end $$;
select public.hunt_egg_add(current_setting('t.h')::uuid, 'under the union stairs'), public.hunt_egg_add(current_setting('t.h')::uuid, 'library 2nd floor'), public.hunt_egg_add(current_setting('t.h')::uuid, 'dcc lobby');
select public.hunt_set_live(current_setting('t.h')::uuid, true);
reset role;
select set_config('t.e1', (select code from public.hunt_eggs where position = 1), false), set_config('t.e2', (select code from public.hunt_eggs where position = 2), false), set_config('t.e3', (select code from public.hunt_eggs where position = 3), false);

-- b scans one, twice: counted once. hunt_now carries no codes or hiding places
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ declare r jsonb; n jsonb; begin
  r := public.hunt_scan(current_setting('t.e1'));
  if (r->>'mine')::int <> 1 or (r->>'first')::boolean is not true then raise exception 'first scan: %', r; end if;
  r := public.hunt_scan(current_setting('t.e1'));
  if (r->>'mine')::int <> 1 or (r->>'first')::boolean then raise exception 'second scan double counted: %', r; end if;
  if (public.hunt_scan('nosuchcode')->>'ok')::boolean then raise exception 'wrong code accepted'; end if;
  n := public.hunt_now();
  if n::text like '%' || current_setting('t.e2') || '%' or n::text like '%library%' then raise exception 'hunt_now leaks codes or places: %', n; end if;
  if (n->>'total')::int <> 3 then raise exception 'total should be 3: %', n; end if;
  begin perform public.hunt_admin_list(); raise exception 'student read the team list'; exception when others then if sqlerrm not like '%team only%' then raise; end if; end;
end $$;
reset role;
-- a student at another school can't scan RPI's egg
select public.test_as('00000000-0000-0000-0000-0000000000ff'); set role authenticated;
do $$ begin if (public.hunt_scan(current_setting('t.e2'))->>'ok')::boolean then raise exception 'other school scanned'; end if; end $$;
reset role;
-- c finds all three first and wins; b finishes second
select public.test_as('00000000-0000-0000-0000-00000000000c'); set role authenticated;
do $$ declare r jsonb; begin
  perform public.hunt_scan(current_setting('t.e1')); perform public.hunt_scan(current_setting('t.e2')); r := public.hunt_scan(current_setting('t.e3'));
  if not (r->>'done')::boolean or not (r->>'i_won')::boolean or (r->>'place')::int <> 1 then raise exception 'c should win: %', r; end if;
end $$;
reset role;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ declare r jsonb; begin
  perform public.hunt_scan(current_setting('t.e2')); r := public.hunt_scan(current_setting('t.e3'));
  if (r->>'i_won')::boolean or (r->>'place')::int <> 2 or r->>'winner_name' <> 'Maya' then raise exception 'b should be second: %', r; end if;
end $$;
reset role;
do $$ begin if (select count(*) from public.admin_alerts where kind = 'hunt') <> 1 then raise exception 'team should be told once'; end if; end $$;
-- turned off: scans are refused
update public.egg_hunts set live = false;
select public.test_as('00000000-0000-0000-0000-00000000000d'); set role authenticated;
do $$ begin if (public.hunt_scan(current_setting('t.e1'))->>'ok')::boolean then raise exception 'scanned a hunt that is off'; end if; end $$;
reset role;
-- deleting an account removes their finds
delete from public.profiles where id = '00000000-0000-0000-0000-00000000000b';
do $$ begin if exists (select 1 from public.hunt_finds where user_id = '00000000-0000-0000-0000-00000000000b') then raise exception 'finds outlived the account'; end if; end $$;
select 'egg hunt: PASSED';
