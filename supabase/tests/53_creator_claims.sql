-- Creator pages made by the rally team, claimed with a private link (migration 347). Everything rolls back.
begin;
create or replace function pg_temp.be(u uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, true), set_config('request.jwt.claim.sub', coalesce(u::text, ''), true), set_config('request.jwt.claim.role', 'authenticated', true); $$;
create or replace function pg_temp.fails(q text, want text) returns void language plpgsql as $$
begin
  perform set_config('rally.bypass', '', true);   -- one request, one setting (this whole test is a single transaction)
  begin execute q; exception when others then
    if sqlerrm not ilike '%' || want || '%' then raise exception 'wrong error for [%]: %', q, sqlerrm; end if; return; end;
  raise exception 'should have been refused: %', q;
end $$;
do $$
declare sch uuid; adm uuid := gen_random_uuid(); u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid(); dom text; other text; d uuid; d2 uuid; c1 text; c2 text; j jsonb; e uuid; n int;
begin
  select id, email_domains[1] into sch, dom from schools where short_name = 'RPI' limit 1;
  select email_domains[1] into other from schools where short_name = 'NYU' limit 1;
  perform set_config('rally.bypass', 'on', true);
  update launch_gate set signups_open = true;
  insert into auth.users (id, email) values (adm, 'cc.admin@' || dom);
  insert into admins (user_id) values (adm);
  update launch_gate set signups_open = false;
  perform set_config('rally.bypass', '', true);

  -- only the rally team can make one
  insert into review_accounts (email, school_id) values ('cc.plain@' || dom, sch);
  insert into auth.users (id, email) values (u3, 'cc.plain@' || dom);
  update profiles set full_name = 'Plain Student', onboarded = true where id = u3;
  perform pg_temp.be(u3);
  perform pg_temp.fails(format('select admin_creator_save(null, %L, ''{"name":"x band"}'')', sch), 'rally team only');
  perform pg_temp.fails(format('select admin_creators(%L)', sch), 'rally team only');

  perform pg_temp.be(adm, 'aal2');
  d := admin_creator_save(null, sch, '{"name":"The Quad Cats","kind":"band","bio":"five piece","area":"Troy"}');
  assert (select handle from creator_drafts where id = d) = 'the.quad.cats', 'handle from the name';
  c1 := admin_creator_link(d) ->> 'code';
  -- a waiting page is private, and its handle is held
  assert creator_page('the.quad.cats') is null, 'a waiting page must not be public';
  perform pg_temp.be(u3);
  perform pg_temp.fails('select creator_save(''{"handle":"the.quad.cats"}'')', 'taken');
  -- the link shows it, signed out
  perform pg_temp.be(null);
  j := claim_preview(c1);
  assert j ->> 'state' = 'ok' and j ->> 'type' = 'creator' and j #>> '{creator,kind}' = 'band', 'preview';
  assert claim_preview('nope') ->> 'state' = 'gone', 'made-up link';

  -- closed: no link, no account. with it: one account, that school only
  assert email_check('new@' || dom) ->> 'state' = 'waitlist', 'closed';
  assert email_check('new@' || dom, c1) ->> 'state' = 'open', 'the link opens it';
  assert email_check('new@' || other, c1) ->> 'state' = 'waitlist', 'another school stays closed';
  perform pg_temp.fails(format('insert into auth.users (id, email) values (gen_random_uuid(), %L)', 'no.link@' || dom), 'open yet');
  insert into auth.users (id, email, raw_user_meta_data) values (u1, 'cat@' || dom, jsonb_build_object('claim', c1));
  assert (select early from profiles where id = u1), 'early account';
  update auth.users set last_sign_in_at = now() where id = u1;
  assert (select signup_user from creator_claim_links where code = c1) = u1, 'the pass is noted';
  assert email_check('second@' || dom, c1) ->> 'state' = 'waitlist', 'one account per link';
  perform pg_temp.fails(format('insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), %L, %L)', 'second@' || dom, jsonb_build_object('claim', c1)), 'open yet');
  update profiles set full_name = 'Cat Person', onboarded = true where id = u1;

  -- before claiming: nothing. can't start some other page either
  perform pg_temp.be(u1);
  assert (my_access() ->> 'limited')::boolean and my_access() -> 'creator' = 'null'::jsonb, 'limited, no page yet';
  perform pg_temp.fails('select creator_save(''{"kind":"dj"}'')', 'january');
  assert claim_creator(c1) = 'the.quad.cats', 'claim';
  perform pg_temp.fails(format('select claim_creator(%L)', c1), 'already been claimed');
  assert claim_preview(c1) ->> 'state' = 'used' and (claim_preview(c1) ->> 'mine')::boolean, 'used, mine';
  assert my_access() #>> '{creator,name}' = 'The Quad Cats', 'their page';
  j := creator_page('the.quad.cats');
  assert j ->> 'full_name' = 'The Quad Cats' and j ->> 'kind' = 'band' and (j ->> 'mine')::boolean, 'public now';
  -- their own page and shows, and nothing else
  perform creator_save('{"bio":"six piece now","name":"Quad Cats"}');
  perform pg_temp.fails(format('insert into posts (school_id, author_id, body) values (%L, %L, ''hello there'')', sch, u1), 'january');
  perform pg_temp.fails(format('insert into events (school_id, title, starts_at, host_user_id, created_by) values (%L, ''party'', now() + interval ''2 days'', %L, %L)', sch, u1, u1), 'january');
  insert into events (school_id, title, starts_at, host_user_id, created_by, as_creator, creator_card) values (sch, 'Quad Cats live', now() + interval '3 days', u1, u1, true, '{"name":"someone else"}') returning id into e;
  assert (select creator_card ->> 'name' from events where id = e) = 'Quad Cats', 'the name can''t be faked';
  assert (select host_name from public_event(e)) = 'Quad Cats', 'the public event says who';
  assert jsonb_array_length(creator_page('the.quad.cats') -> 'shows') = 1, 'on their page';
  perform creator_save('{"name":"The Quad Cats","handle":"quadcats"}');
  assert (select creator_card ->> 'name' = 'The Quad Cats' and creator_card ->> 'handle' = 'quadcats' from events where id = e), 'a new name follows';
  assert personal_events_left() = 2, 'shows don''t use the two posts';
  for n in 1..9 loop insert into events (school_id, title, starts_at, host_user_id, created_by, as_creator) values (sch, 'show ' || n, now() + interval '9 days', u1, u1, true); end loop;
  perform pg_temp.fails(format('insert into events (school_id, title, starts_at, host_user_id, created_by, as_creator) values (%L, ''show 11'', now() + interval ''9 days'', %L, %L, true)', sch, u1, u1), '10 shows');
  -- someone without a page can't host as one
  perform pg_temp.be(u3);
  perform pg_temp.fails(format('insert into events (school_id, title, starts_at, host_user_id, created_by, as_creator) values (%L, ''fake show'', now() + interval ''2 days'', %L, %L, true)', sch, u3, u3), 'creator page first');

  -- sign-ups open: an ordinary account, with nothing to do
  update launch_gate set signups_open = true;
  perform pg_temp.be(u1);
  assert not (my_access() ->> 'limited')::boolean, 'full app';
  insert into posts (school_id, author_id, body) values (sch, u1, 'hello there');
  update launch_gate set signups_open = false;

  -- edit, revoke, new link, expiry
  perform pg_temp.be(adm, 'aal2');
  perform pg_temp.fails(format('select admin_creator_save(%L, null, ''{"name":"mine now"}'')', d), 'theirs');
  perform pg_temp.fails(format('select admin_creator_remove(%L)', d), 'theirs');
  d2 := admin_creator_save(null, sch, '{"name":"DJ Night","handle":"@dj.night"}');
  c1 := admin_creator_link(d2) ->> 'code'; c2 := admin_creator_link(d2) ->> 'code';
  assert claim_preview(c1) ->> 'state' = 'expired' and claim_preview(c2) ->> 'state' = 'ok', 'a new link ends the old one';
  assert email_check('x@' || dom, c1) ->> 'state' = 'waitlist', 'an ended link is no pass';
  perform pg_temp.be(u1);
  perform pg_temp.fails(format('select claim_creator(%L)', c2), 'already have a creator page');
  update creator_claim_links set expires_at = now() - interval '1 minute' where code = c2;
  perform pg_temp.be(u3);
  perform pg_temp.fails(format('select claim_creator(%L)', c2), 'expired');
  -- the wrong person claimed it: back to waiting, their shows come down
  perform pg_temp.be(adm, 'aal2');
  perform admin_creator_undo(d);
  assert not exists (select 1 from creators where user_id = u1) and creator_page('quadcats') is null, 'their page is gone';
  assert (select status from events where id = e) = 'cancelled', 'shows cancelled';
  assert (select x ->> 'state' from jsonb_array_elements(admin_creators(sch, 'quad')) x) = 'unclaimed', 'waiting again';
  perform admin_creator_remove(d2);
  assert not exists (select 1 from creator_claim_links where code = c2), 'gone with its links';
  -- deleting the account takes the page we made with it
  c1 := admin_creator_link(d) ->> 'code';
  perform pg_temp.be(u3); perform claim_creator(c1);
  delete from auth.users where id = u3;
  assert not exists (select 1 from creator_drafts where id = d), 'nothing left behind';
  raise notice 'creator claims: ok';
end $$;
-- the tables and helpers aren't readable by the app
do $$ begin
  assert not has_function_privilege('anon', 'public.claim_creator(text)', 'execute') and not has_function_privilege('authenticated', 'public.creator_card_of(uuid)', 'execute')
     and not has_function_privilege('anon', 'public.admin_creators(uuid,text,text)', 'execute') and has_function_privilege('anon', 'public.claim_preview(text)', 'execute');
  assert (select relrowsecurity from pg_class where relname = 'creator_drafts') and (select relrowsecurity from pg_class where relname = 'creator_claim_links');
end $$;
rollback;
