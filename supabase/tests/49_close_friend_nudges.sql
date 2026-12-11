-- "x is going" nudges only come from close friends once you have a list (283). Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('rally.bypass', 'on', false);
insert into public.events (id, school_id, title, starts_at, visibility, status, created_by, host_user_id)
  select '00000000-0000-0000-0000-0000000e0283', school_id, 'pitch night', now() + interval '1 day', 'campus', 'scheduled', id, id from public.profiles where id = '00000000-0000-0000-0000-00000000000d';
-- jamie (a) keeps a close friends list with only ava (b) on it
insert into public.share_groups (id, owner_id, name) values ('00000000-0000-0000-0000-0000000c0283', '00000000-0000-0000-0000-00000000000a', 'close friends');
insert into public.share_group_members values ('00000000-0000-0000-0000-0000000c0283', '00000000-0000-0000-0000-00000000000b');
-- maya (c) is a friend but not a close friend: no nudge for jamie; ava, who has no list, still hears about it
insert into public.event_rsvps (event_id, user_id, status) values ('00000000-0000-0000-0000-0000000e0283', '00000000-0000-0000-0000-00000000000c', 'going');
do $$ begin
  if exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-00000000000a' and kind = 'going') then raise exception 'nudged by someone not on the close friends list'; end if;
  if not exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-00000000000b' and kind = 'going') then raise exception 'no list should still nudge'; end if;
end $$;
-- ava (b) is on the list: jamie hears
insert into public.event_rsvps (event_id, user_id, status) values ('00000000-0000-0000-0000-0000000e0283', '00000000-0000-0000-0000-00000000000b', 'going');
do $$ begin
  if not exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-00000000000a' and kind = 'going') then raise exception 'close friend going should nudge'; end if;
end $$;
select 'close friend nudges: PASSED';
