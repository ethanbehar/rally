-- Quests on a schedule. Run after tools/db/run.sh and tools/db/people.sql. Raises on any wrong result.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('t.s', (select id::text from public.schools where short_name = 'RPI'), false);
-- three draft quests with two stops each
insert into public.places (id, school_id, name) select ('00000000-0000-0000-0000-0000000e0' || n || '00')::uuid, current_setting('t.s')::uuid, 'Spot ' || n from generate_series(1, 2) n;
insert into public.quests (id, school_id, slug, title, starts_at, hidden) select ('00000000-0000-0000-0000-0000000f000' || n)::uuid, current_setting('t.s')::uuid, 'q' || n, 'quest ' || n, now(), true from generate_series(1, 3) n;
insert into public.quest_stops (quest_id, place_id, sort) select q.id, p.id, 0 from public.quests q cross join public.places p where q.slug in ('q1', 'q2', 'q3');

-- a student can't touch the list
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ begin perform public.quest_schedule_get(); raise exception 'student read the list'; exception when others then if sqlerrm not like '%admins only%' then raise; end if; end $$;
reset role;

-- the team lines up all three
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select public.quest_queue_add('00000000-0000-0000-0000-0000000f0001'), public.quest_queue_add('00000000-0000-0000-0000-0000000f0002'), public.quest_queue_add('00000000-0000-0000-0000-0000000f0003');
do $$ declare j jsonb := public.quest_schedule_get(); begin
  if jsonb_array_length(j->'queue') <> 3 then raise exception 'queue should have 3: %', j; end if;
  if j->>'holding' <> 'few' then raise exception 'no active people, should be holding: %', j->>'holding'; end if;
end $$;
reset role;

-- under the minimum: nothing goes out, no alerts, however many days pass
select public.quest_schedule_tick(now() + interval '20 days');
do $$ begin
  if exists (select 1 from public.quests where slug like 'q_' and not hidden) then raise exception 'released while holding'; end if;
  if exists (select 1 from public.admin_alerts where kind = 'quest') then raise exception 'alerted while holding'; end if;
end $$;

-- lower the minimum to 2 and make two people active
update public.quest_schedule set min_active = 2;
insert into public.analytics_events (user_id, school_id, name) values ('00000000-0000-0000-0000-00000000000b', current_setting('t.s')::uuid, 'open'), ('00000000-0000-0000-0000-00000000000c', current_setting('t.s')::uuid, 'open');
-- crossing the line: the first release is three days out, and the heads-up comes before it, once
select public.quest_schedule_tick(now());
do $$ begin
  if (select next_at from public.quest_schedule) < now() + interval '2 days' then raise exception 'first release should be days away, not at once'; end if;
  if exists (select 1 from public.quests where slug like 'q_' and not hidden) then raise exception 'released at once on crossing the line'; end if;
end $$;
select set_config('t.next', (select next_at::text from public.quest_schedule), false);
select public.quest_schedule_tick(current_setting('t.next')::timestamptz - interval '2 days');
select public.quest_schedule_tick(current_setting('t.next')::timestamptz - interval '1 day');
do $$ begin
  if (select count(*) from public.admin_alerts where kind = 'quest' and title like 'next quest goes out%') <> 1 then raise exception 'heads-up should be sent exactly once'; end if;
  if (select body from public.admin_alerts where kind = 'quest' limit 1) not like 'quest 1%' then raise exception 'heads-up should name quest 1'; end if;
end $$;

-- the team skips quest 1 and moves quest 3 up: quest 3 should go out next
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select public.quest_queue_skip();
select public.quest_queue_move('00000000-0000-0000-0000-0000000f0003', -1);
do $$ begin if (public.quest_schedule_get()->'queue'->0->>'title') <> 'quest 3' then raise exception 'quest 3 should be next: %', public.quest_schedule_get()->'queue'; end if; end $$;
reset role;

-- release day: quest 3 becomes visible to students and the date moves on 14 days
select public.quest_schedule_tick(current_setting('t.next')::timestamptz + interval '1 hour');
do $$ begin
  if (select hidden from public.quests where slug = 'q3') then raise exception 'quest 3 should be out'; end if;
  if (select hidden from public.quests where slug = 'q1') is not true then raise exception 'quest 1 should still wait'; end if;
  if abs(extract(epoch from (select next_at from public.quest_schedule) - current_setting('t.next')::timestamptz) / 86400 - 14) > 0.1 then raise exception 'next should be 14 days on'; end if;
end $$;

-- release the rest by hand; the empty list is said once, not every day
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select public.quest_release_now(null); select public.quest_release_now(null);
reset role;
select public.quest_schedule_tick(now() + interval '30 days'); select public.quest_schedule_tick(now() + interval '31 days'); select public.quest_schedule_tick(now() + interval '32 days');
do $$ begin
  if exists (select 1 from public.quests where slug like 'q_' and hidden) then raise exception 'all three should be out'; end if;
  if (select count(*) from public.admin_alerts where kind = 'quest' and title = 'the quest list is empty') > 1 then raise exception 'empty list alert repeated'; end if;
end $$;
select 'quest schedule: PASSED';
