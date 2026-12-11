-- analytics_features (285): runs for an admin, counts real people's feature use and event turnout, refuses others.
-- Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('rally.bypass', 'on', false);
insert into public.events (id, school_id, title, starts_at, visibility, status, created_by, host_user_id)
  select '00000000-0000-0000-0000-0000000e0285', school_id, 'board games', now() - interval '2 hours', 'campus', 'scheduled', id, id from public.profiles where id = '00000000-0000-0000-0000-00000000000d';
insert into public.event_rsvps (event_id, user_id, status) values ('00000000-0000-0000-0000-0000000e0285', '00000000-0000-0000-0000-00000000000b', 'going'), ('00000000-0000-0000-0000-0000000e0285', '00000000-0000-0000-0000-00000000000c', 'going');
insert into public.event_checkins (event_id, code) values ('00000000-0000-0000-0000-0000000e0285', '4242') on conflict do nothing;
update public.event_rsvps set checked_in_at = now() where event_id = '00000000-0000-0000-0000-0000000e0285' and user_id = '00000000-0000-0000-0000-00000000000b';
insert into public.analytics_events (user_id, school_id, name, props) select id, school_id, 'item', jsonb_build_object('item', 'event:00000000-0000-0000-0000-0000000e0285', 'act', 'open') from public.profiles where id in ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000e');
select set_config('rally.bypass', 'off', false);
create temp table got (j jsonb); grant all on got to authenticated;
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into got select public.analytics_features(30, null);
reset role;
do $$ declare j jsonb := (select j from got); ev jsonb; begin
  if not exists (select 1 from jsonb_array_elements(j -> 'features') f where f ->> 'k' = 'going to events' and (f ->> 'people')::int >= 2) then raise exception 'going to events not counted: %', j -> 'features'; end if;
  select t into ev from jsonb_array_elements(j -> 'events' -> 'top') t where t ->> 'title' = 'board games';
  if ev is null then raise exception 'event missing from top: %', j -> 'events'; end if;
  if (ev ->> 'going')::int <> 2 or (ev ->> 'came')::int <> 1 or (ev ->> 'opened')::int <> 3 then raise exception 'event numbers wrong: %', ev; end if;
end $$;
-- someone who isn't an admin or a moderator gets nothing
select public.test_as('00000000-0000-0000-0000-00000000000e'); set role authenticated;
do $$ begin perform public.analytics_features(30, null); raise exception 'should have refused'; exception when others then if sqlerrm not like '%only%' then raise; end if; end $$;
reset role;
select 'analytics features: PASSED';
-- the host's own numbers for their event (286)
create temp table hs (j jsonb); grant all on hs to authenticated;
select public.test_as('00000000-0000-0000-0000-00000000000d'); set role authenticated;
insert into hs select public.event_host_stats('00000000-0000-0000-0000-0000000e0285');
reset role;
do $$ declare j jsonb := (select j from hs); begin
  if (j ->> 'opened')::int <> 3 or (j ->> 'going')::int <> 2 or (j ->> 'came')::int <> 1 or jsonb_array_length(j -> 'going_week') <> 7 then raise exception 'host stats wrong: %', j; end if;
end $$;
select public.test_as('00000000-0000-0000-0000-00000000000e'); set role authenticated;
do $$ begin perform public.event_host_stats('00000000-0000-0000-0000-0000000e0285'); raise exception 'should have refused'; exception when others then if sqlerrm not like '%hosts only%' then raise; end if; end $$;
reset role;
select 'event host stats: PASSED';
