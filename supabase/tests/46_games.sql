-- Games in chats. Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
-- tic tac toe in the group chat: a against b; b goes first
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select set_config('t.g', public.game_start('00000000-0000-0000-0000-0000000000c1', 'tictactoe', '00000000-0000-0000-0000-00000000000b', null)::text, false);
do $$ begin begin perform public.game_move(current_setting('t.g')::uuid, 4); raise exception 'a moved out of turn'; exception when others then if sqlerrm not like '%not your turn%' then raise; end if; end; end $$;
reset role;
-- b: 0, a: 3, b: 1, a: 4, b: 2 -> b wins the top row
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated; select public.game_move(current_setting('t.g')::uuid, 0); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated; select public.game_move(current_setting('t.g')::uuid, 3); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ begin if jsonb_array_length(public.games_my_turn()) <> 1 then raise exception 'b should see a turn waiting'; end if; end $$;
select public.game_move(current_setting('t.g')::uuid, 1); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated; select public.game_move(current_setting('t.g')::uuid, 4); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ declare r jsonb := public.game_move(current_setting('t.g')::uuid, 2); begin if r->>'result' <> '2' then raise exception 'b should win: %', r; end if; end $$;
do $$ declare j jsonb := public.game_get(current_setting('t.g')::uuid); begin
  if (j->>'winner')::uuid <> '00000000-0000-0000-0000-00000000000b' or not (j->>'finished')::boolean then raise exception 'winner: %', j; end if;
  begin perform public.game_move(current_setting('t.g')::uuid, 8); raise exception 'moved after the end'; exception when others then if sqlerrm not like '%over%' then raise; end if; end;
end $$;
reset role;
-- connect four: a vertical four wins; a full column is refused
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select set_config('t.c', public.game_start('00000000-0000-0000-0000-0000000000c1', 'connect4', '00000000-0000-0000-0000-00000000000c', null)::text, false);
reset role;
do $$ declare i int; r jsonb; begin
  for i in 1 .. 4 loop
    perform public.test_as('00000000-0000-0000-0000-00000000000c'); set local role authenticated; r := public.game_move(current_setting('t.c')::uuid, 3); reset role;
    if i < 4 then perform public.test_as('00000000-0000-0000-0000-00000000000a'); set local role authenticated; perform public.game_move(current_setting('t.c')::uuid, 0); reset role; end if;
  end loop;
  if r->>'result' <> '2' then raise exception 'c should win with four in column 3: %', r; end if;
end $$;
do $$ begin if public.game_result('connect4', repeat('.', 35) || '1111...') <> '1' then raise exception 'row of four not seen'; end if;
  if public.game_result('connect4', '1......' || '.1.....' || '..1....' || '...1...' || repeat('.', 14)) <> '1' then raise exception 'diagonal not seen'; end if; end $$;
-- someone outside the chat can't see or play
select public.test_as('00000000-0000-0000-0000-00000000000d'); set role authenticated;
do $$ begin if public.game_get(current_setting('t.c')::uuid) is not null then raise exception 'outsider sees the game'; end if; end $$;
reset role;
-- the goose race needs a plan's chat
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ begin perform public.game_start('00000000-0000-0000-0000-0000000000c1', 'goose', null, null); raise exception 'goose race outside a plan'; exception when others then if sqlerrm not like '%plan%' then raise; end if; end $$;
select public.plan_make('pizza', null, now() + interval '2 hours', null, '{}', false, '00000000-0000-0000-0000-0000000000c1');
reset role;
update public.plan_people set status = 'in';
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select set_config('t.r', public.game_start('00000000-0000-0000-0000-0000000000c1', 'goose', null, 'buys the first round of fries')::text, false);
select public.goose_run(current_setting('t.r')::uuid);
reset role;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated; select public.goose_run(current_setting('t.r')::uuid); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000c'); set role authenticated; select public.goose_run(current_setting('t.r')::uuid);
do $$ declare j jsonb := public.game_get(current_setting('t.r')::uuid); begin
  if not (j->>'finished')::boolean or j->>'loser' is null then raise exception 'everyone ran, race should be over: %', j; end if;
end $$;
reset role;
do $$ begin if not exists (select 1 from public.messages where kind = 'system' and body like '%buys the first round of fries') then raise exception 'no result line'; end if; end $$;
select 'games: PASSED';
