-- Founding members lists and the org welcome. Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('rally.bypass', 'on', false);
update public.profiles set founding = false, founding_at = null, founding_how = null where true;
select set_config('rally.bypass', '', false);
-- a student can't give themselves the badge
select public.test_as('00000000-0000-0000-0000-00000000000d'); set role authenticated;
do $$ begin update public.profiles set founding = true where id = auth.uid(); raise exception 'gave myself the badge'; exception when others then if sqlerrm not like '%rally team%' then raise; end if; end $$;
reset role;
-- the team gives it to d by hand: recorded as by hand, by a
select public.test_admin('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select public.founding_set('00000000-0000-0000-0000-00000000000d', true);
reset role;
do $$ begin
  if (select founding_how from public.profiles where id = '00000000-0000-0000-0000-00000000000d') <> 'hand' then raise exception 'should be by hand'; end if;
  if (select founding_by from public.profiles where id = '00000000-0000-0000-0000-00000000000d') <> '00000000-0000-0000-0000-00000000000a' then raise exception 'should be by a'; end if;
end $$;
-- the automatic path: a new student finishing sign-up becomes a founding member, recorded as automatic
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'newbie@rpi.edu');
select public.test_as('00000000-0000-0000-0000-0000000000a7'); set role authenticated;
update public.profiles set onboarded = true where id = auth.uid();
reset role;
do $$ begin if (select founding_how from public.profiles where id = '00000000-0000-0000-0000-0000000000a7') is distinct from 'auto' then raise exception 'should be automatic: %', (select row(founding, founding_how) from public.profiles where id = '00000000-0000-0000-0000-0000000000a7'); end if; end $$;
-- the list for everyone: in order, numbered; a suspended one isn't shown
select set_config('rally.bypass', 'on', false); update public.profiles set founding = true where id = '00000000-0000-0000-0000-00000000000e'; update public.profiles set suspended_at = now() where id = '00000000-0000-0000-0000-00000000000e'; select set_config('rally.bypass', '', false);
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ declare j jsonb := public.founding_members(); begin
  if jsonb_array_length(j->'people') <> 2 then raise exception 'expected 2 shown: %', j; end if;
  if (j->'people'->0->>'n')::int <> 1 or j->'people'->0->>'full_name' <> 'Jordan Lee' then raise exception 'Jordan should be no. 1: %', j; end if;
  begin perform public.founding_admin_list(null); raise exception 'student read the team list'; exception when others then if sqlerrm not like '%admins only%' then raise; end if; end;
end $$;
reset role;

-- an org with a #general; a makes it, b joins
select set_config('t.o', gen_random_uuid()::text, false);
insert into public.orgs (id, school_id, name, slug, category, status, join_policy, created_by) select current_setting('t.o')::uuid, school_id, 'Climbing Club', 'climbing-club-t', 'sports', 'active', 'open', id from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
insert into public.threads (school_id, kind, name, org_id) select school_id, 'org_channel', 'general', current_setting('t.o')::uuid from public.orgs where id = current_setting('t.o')::uuid;
insert into public.org_members (org_id, user_id, role, status) values (current_setting('t.o')::uuid, '00000000-0000-0000-0000-00000000000a', 'owner', 'active');
-- the officer writes a welcome; a member can't
select public.test_as('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select public.org_welcome_set(current_setting('t.o')::uuid, 'welcome! first climb is thursday, shoes are in the bin by the door');
reset role;
update public.orgs set welcome_note_at = now() - interval '5 minutes' where id = current_setting('t.o')::uuid;
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select public.join_org(current_setting('t.o')::uuid, null);
do $$ begin
  if public.org_welcome_get(current_setting('t.o')::uuid) ->> 'note' not like 'welcome!%' then raise exception 'b should get the welcome'; end if;
  perform public.org_welcome_seen(current_setting('t.o')::uuid);
  if public.org_welcome_get(current_setting('t.o')::uuid) is not null then raise exception 'welcome shown twice'; end if;
  begin perform public.org_welcome_set(current_setting('t.o')::uuid, 'hi'); raise exception 'member wrote the welcome'; exception when others then if sqlerrm not like '%only officers%' then raise; end if; end;
end $$;
reset role;
do $$ declare g uuid := (select id from public.threads where org_id = current_setting('t.o')::uuid); begin
  if (select count(*) from public.messages where thread_id = g and body = 'Ava Patel joined') <> 1 then raise exception 'expected one joined line: %', (select array_agg(body) from public.messages where thread_id = g); end if;
  if exists (select 1 from public.messages where thread_id = g and body like 'Jamie%') then raise exception 'a line for the creator'; end if;
end $$;
-- b leaves and rejoins straight away: no second line; c joins soon after: the line becomes "Ava Patel and Maya Smith joined"
delete from public.org_members where org_id = current_setting('t.o')::uuid and user_id = '00000000-0000-0000-0000-00000000000b';
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated; select public.join_org(current_setting('t.o')::uuid, null); reset role;
select public.test_as('00000000-0000-0000-0000-00000000000c'); set role authenticated; select public.join_org(current_setting('t.o')::uuid, null); reset role;
do $$ declare g uuid := (select id from public.threads where org_id = current_setting('t.o')::uuid); begin
  if (select count(*) from public.messages where thread_id = g and kind = 'system') <> 1 then raise exception 'expected one shared line: %', (select array_agg(body) from public.messages where thread_id = g); end if;
  if (select body from public.messages where thread_id = g and kind = 'system') <> 'Ava Patel and Maya Smith joined' then raise exception 'line reads: %', (select body from public.messages where thread_id = g); end if;
end $$;
select 'founding and welcome: PASSED';
