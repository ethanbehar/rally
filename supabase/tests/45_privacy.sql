-- Download my data covers the new tables; deleting an account removes the person's rows from them.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
select set_config('t.s', (select school_id::text from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), false);
insert into public.regular_spots (user_id, school_id, place, key) values ('00000000-0000-0000-0000-00000000000b', current_setting('t.s')::uuid, 'Folsom', 'folsom');
insert into public.shoutouts (school_id, from_id, to_name, body) values (current_setting('t.s')::uuid, '00000000-0000-0000-0000-00000000000b', 'the bus driver', 'always waits');
insert into public.borrows (school_id, user_id, kind, what) values (current_setting('t.s')::uuid, '00000000-0000-0000-0000-00000000000b', 'need', 'a ladder');
insert into public.plans (school_id, host_id, what, at) values (current_setting('t.s')::uuid, '00000000-0000-0000-0000-00000000000b', 'dinner at commons', now() + interval '1 day');
insert into public.phone_hashes (user_id, hash) values ('00000000-0000-0000-0000-00000000000b', repeat('ab', 32));
select public.test_as('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ declare j jsonb := public.export_my_data(); begin
  if jsonb_array_length(j->'regular_spots') <> 1 or jsonb_array_length(j->'shoutouts_you_wrote') <> 1 or jsonb_array_length(j->'borrow_and_lend') <> 1 or jsonb_array_length(j->'plans_you_made') <> 1 then raise exception 'export missing rows: %', j; end if;
  if j->>'phone_number' not like 'added%' then raise exception 'export should say a phone was added'; end if;
  if j::text like '%abababab%' then raise exception 'export leaks the phone code'; end if;
  perform public.delete_my_account();
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.regular_spots where user_id = '00000000-0000-0000-0000-00000000000b') or exists (select 1 from public.shoutouts where from_id = '00000000-0000-0000-0000-00000000000b')
     or exists (select 1 from public.borrows where user_id = '00000000-0000-0000-0000-00000000000b') or exists (select 1 from public.plans where host_id = '00000000-0000-0000-0000-00000000000b')
     or exists (select 1 from public.phone_hashes where user_id = '00000000-0000-0000-0000-00000000000b') then raise exception 'rows outlived the account'; end if;
end $$;
select 'privacy: PASSED';
