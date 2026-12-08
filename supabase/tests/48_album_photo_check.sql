-- Album photos go to the automatic photo check. Run after tools/db/run.sh and tools/db/people.sql.
\set ON_ERROR_STOP on
set client_min_messages = warning;
reset role;
insert into public.moments (id, school_id, title, live) select '00000000-0000-0000-0000-00000000f00d', school_id, 'snow', true from public.profiles where id = '00000000-0000-0000-0000-00000000000c';
select public.test_as('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select public.moment_add('00000000-0000-0000-0000-00000000f00d', 'moments/x.jpg', 'the quad') is not null;
reset role;
do $$ begin if not exists (select 1 from public.mod_queue where kind = 'album_photo' and images = array['media:moments/x.jpg'] and school_id is not null) then raise exception 'album photo not queued for the check'; end if; end $$;
select 'album photo check: PASSED';
