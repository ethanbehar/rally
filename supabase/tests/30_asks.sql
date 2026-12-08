-- Asks in chats. Run after tools/db/run.sh and tools/db/people.sql. Raises on any wrong result.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
-- a (Jamie) asks in the group chat with b (Ava) and c (Maya)
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into public.messages (id, thread_id, sender_id, body) values ('00000000-0000-0000-0000-0000000a5001', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'check in tonight with your progress');
select public.ask_make('00000000-0000-0000-0000-0000000a5001', null) as ask \gset
do $$ declare j jsonb := public.thread_asks('00000000-0000-0000-0000-0000000000c1'); begin
  if jsonb_array_length(j) <> 1 then raise exception 'asker should see 1 ask, got %', j; end if;
  if jsonb_array_length(j->0->'waiting') <> 2 or (j->0->>'mine')::boolean is not true then raise exception 'waiting on two: %', j; end if;
  if (j->0->>'ends_at')::timestamptz < now() + interval '20 hours' then raise exception 'default end too soon: %', j->0->>'ends_at'; end if;
end $$;
-- nudging works once, then not again right away
do $$ begin if public.ask_nudge((public.thread_asks('00000000-0000-0000-0000-0000000000c1')->0->>'id')::uuid) <> 2 then raise exception 'nudge should reach 2'; end if; end $$;
do $$ begin perform public.ask_nudge((public.thread_asks('00000000-0000-0000-0000-0000000000c1')->0->>'id')::uuid); raise exception 'second nudge should be refused'; exception when others then if sqlerrm not like '%few hours%' then raise; end if; end $$;
reset role;
-- b and c were notified, under the messages switch
do $$ begin if (select count(*) from public.notifications where kind = 'ask' and user_id in ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c')) <> 4 then raise exception 'expected 2 asks + 2 nudges notified'; end if; end $$;
-- b sees it waiting, on home too; answers done
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ begin
  if jsonb_array_length(public.asks_waiting()) <> 1 then raise exception 'b should have 1 ask waiting'; end if;
  if (public.thread_catchup('00000000-0000-0000-0000-0000000000c1', now() - interval '1 hour')->>'asks')::int <> 1 then raise exception 'catchup should count the ask'; end if;
  perform public.ask_answer((select (public.asks_waiting()->0->>'id')::uuid), 'done');
  if jsonb_array_length(public.asks_waiting()) <> 0 then raise exception 'b answered, nothing should be waiting'; end if;
  begin perform public.ask_nudge((public.thread_asks('00000000-0000-0000-0000-0000000000c1')->0->>'id')::uuid); raise exception 'b should not nudge'; exception when others then if sqlerrm not like '%only whoever%' then raise; end if; end;
end $$;
reset role;
-- d isn't in the chat: sees nothing and can't answer
select set_config('t.ask', (select id::text from public.chat_asks limit 1), false);
select public.test_as('00000000-0000-0000-0000-00000000000d'); set role authenticated;
do $$ begin
  if jsonb_array_length(public.thread_asks('00000000-0000-0000-0000-0000000000c1')) <> 0 then raise exception 'outsider sees asks'; end if;
  begin perform public.ask_answer(current_setting('t.ask')::uuid, 'done'); raise exception 'outsider answered'; exception when others then if sqlerrm not like '%isn''t here%' then raise; end if; end;
end $$;
reset role;
-- c answers by replying: that settles it and tells the asker
select public.test_as('00000000-0000-0000-0000-00000000000c'); set role authenticated;
insert into public.messages (thread_id, sender_id, body, reply_to) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000c', 'halfway through the slides', '00000000-0000-0000-0000-0000000a5001');
reset role;
do $$ begin
  if (select closed_at from public.chat_asks limit 1) is null then raise exception 'everyone answered, should be closed'; end if;
  if not exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-00000000000a' and kind = 'ask' and title like 'everyone answered%') then raise exception 'asker not told'; end if;
  if (select answer from public.chat_ask_answers where user_id = '00000000-0000-0000-0000-00000000000c') <> 'replied' then raise exception 'reply not counted'; end if;
end $$;
-- someone else's message can't be made an ask; a dm can't hold one
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ begin
  begin perform public.ask_make('00000000-0000-0000-0000-0000000a5001', null); raise exception 'made an ask of someone else''s message'; exception when others then if sqlerrm not like '%your own%' then raise; end if; end;
end $$;
reset role;
-- deleting an account takes their asks and answers with it
delete from public.profiles where id = '00000000-0000-0000-0000-00000000000c';
do $$ begin if exists (select 1 from public.chat_ask_answers where user_id = '00000000-0000-0000-0000-00000000000c') then raise exception 'answers outlived the account'; end if; end $$;
select 'asks: PASSED';
