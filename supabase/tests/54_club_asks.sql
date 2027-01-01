-- Adding or asking for a club with proof (migration 350). Everything rolls back.
begin;
create or replace function pg_temp.be(u uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', case when u is null then '' else json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text end, true), set_config('request.jwt.claim.sub', coalesce(u::text, ''), true), set_config('rally.bypass', '', true); $$;
create or replace function pg_temp.fails(q text, want text) returns void language plpgsql as $$
begin begin execute q; exception when others then if sqlerrm not ilike '%' || want || '%' then raise exception 'wrong error for [%]: %', q, sqlerrm; end if; return; end; raise exception 'should have been refused: %', q; end $$;
do $$
declare sch uuid; dom text; adm uuid := gen_random_uuid(); o uuid; j jsonb; r jsonb; n int;
begin
  select id, email_domains[1] into sch, dom from schools where short_name = 'RPI' limit 1;
  update launch_gate set signups_open = true;
  insert into auth.users (id, email) values (adm, 'ca.admin@' || dom); insert into admins (user_id) values (adm);
  update launch_gate set signups_open = false;
  perform set_config('rally.bypass', 'on', true);
  insert into orgs (school_id, name, slug, initials, category, kind, join_policy, listed, status, unclaimed) values (sch, 'Zebra and Yak Society', 'zebra-yak-t', 'ZY', 'interest', 'club', 'open', true, 'active', true) returning id into o;
  -- signed out, a club we list
  perform pg_temp.be(null);
  perform pg_temp.fails(format('select club_ask(%L, null, null, ''Sam Lee'', ''president'', ''sam@gmail.com'', ''@zebra'')', o), 'school email');
  perform pg_temp.fails(format('select club_ask(%L, null, null, ''Sam Lee'', ''president'', ''sam@%s'', '''')', o, dom), 'shows it');
  perform pg_temp.fails(format('select club_ask(null, ''Brand New Club'', ''nowhere'', ''Sam'', ''president'', ''sam@%s'', ''@brandnew'')', dom), 'pick a school');
  assert club_ask(o, null, null, 'Sam Lee', 'president', 'Sam@' || dom, '@zebra');
  assert club_ask(o, null, null, 'Sam Lee', 'president', 'sam@' || dom, '@zebra, newer'), 'asking twice is fine';
  -- typing the name of a listed one lands on it; one that isn't listed is kept as new
  assert club_ask(null, 'zebra & yak society', 'rpi', 'Ann Oh', 'vp', 'ann@' || dom, 'instagram.com/zy');
  assert club_ask(null, 'Brand New Club', 'RPI', 'Bo Li', 'founder', 'bo@' || dom, 'instagram.com/bnc');
  perform pg_temp.fails('select admin_club_asks()', 'rally team only');
  perform pg_temp.be(adm, 'aal2');
  select jsonb_agg(x order by array_position(array['sam@' || dom, 'ann@' || dom, 'bo@' || dom], x ->> 'email')) into j from jsonb_array_elements(admin_club_asks()) x where x ->> 'email' in ('sam@' || dom, 'ann@' || dom, 'bo@' || dom);
  assert jsonb_array_length(j) = 3 and j -> 0 ->> 'proof' = '@zebra, newer' and (j -> 1 ->> 'org_id')::uuid = o and not (j -> 2 ->> 'listed')::boolean, j::text;
  assert exists (select 1 from notifications where user_id = adm and link = '/club-builder'), 'the team hears about it';
  -- yes to the new one: a page, and a working link
  r := admin_club_ask_yes((j -> 2 ->> 'id')::uuid);
  assert r ->> 'email' = 'bo@' || dom and claim_preview(r ->> 'code') ->> 'state' = 'ok', 'link works';
  assert (select unclaimed and listed from orgs where school_id = sch and name = 'Brand New Club'), 'page made, still unclaimed until they use the link';
  perform admin_club_ask_no((j -> 1 ->> 'id')::uuid);
  assert not exists (select 1 from club_asks where email = 'ann@' || dom), 'a no is deleted';
  -- someone runs it now
  perform set_config('rally.claim_ok', 'on', true); update orgs set unclaimed = false where id = o;
  assert not exists (select 1 from jsonb_array_elements(admin_club_asks()) x where (x ->> 'org_id')::uuid = o), 'drops off once claimed';
  perform pg_temp.be(null);
  perform pg_temp.fails(format('select club_ask(%L, null, null, ''X Y'', ''vp'', ''xy@%s'', ''@zebra'')', o, dom), 'already has someone');
  for n in 1..5 loop perform club_ask(null, 'Spam Club ' || n, 'rpi', 'Spam Er', 'vp', 'spam@' || dom, 'link here'); end loop;
  perform pg_temp.fails(format('select club_ask(null, ''Spam Club 6'', ''rpi'', ''Spam Er'', ''vp'', ''spam@%s'', ''link here'')', dom), 'tomorrow');
  raise notice 'club asks: ok';
end $$;
do $$ begin assert not has_function_privilege('anon', 'public.admin_club_ask_yes(uuid)', 'execute') and has_function_privilege('anon', 'public.club_ask(uuid,text,text,text,text,text,text)', 'execute') and (select relrowsecurity from pg_class where relname = 'org_proofs'); end $$;
rollback;
