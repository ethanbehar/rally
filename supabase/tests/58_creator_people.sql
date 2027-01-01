-- a page with more than one person, following it, posting as it, and who can't
begin;
do $$
declare a uuid; b uuid; x uuid; ok boolean; pg jsonb; pid uuid; n int;
  procedure_dummy int;
begin
  select id into a from profiles where deleted_at is null and school_id is not null order by id limit 1;
  select id into b from profiles where id <> a and deleted_at is null and school_id = (select school_id from profiles where id = a) order by id limit 1;
  select id into x from profiles where id not in (a, b) and deleted_at is null and school_id = (select school_id from profiles where id = a) order by id limit 1;
  assert a is not null and b is not null and x is not null, 'needs three people';
  delete from creators where user_id in (a, b, x);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', a::text, true);
  perform creator_save('{"kind":"band","name":"Pseudosky","handle":"pseudosky"}');
  perform creator_people_add(b, 'drums');
  assert exists (select 1 from notifications where user_id = b and kind = 'creator_invite'), 'asked';
  -- not yet: they can't change it
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', b::text, true);
  ok := false; begin perform creator_save('{"bio":"no"}', a); exception when others then ok := true; end; assert ok, 'asked is not in';
  assert (creator_page('pseudosky') ->> 'asked')::boolean, 'sees the question';
  assert jsonb_array_length(creator_page('pseudosky') -> 'people') = 1, 'not named before saying yes';
  perform creator_people_answer(a, true);
  perform creator_save('{"bio":"five of us","show_owner":false}', a);
  assert (select bio = 'five of us' and show_owner from creators where user_id = a), 'a member can edit, not hide the owner';
  assert (creator_page('pseudosky') ->> 'can_edit')::boolean and jsonb_array_length(creator_page('pseudosky') -> 'people') = 2, 'named';
  assert jsonb_array_length(creator_pages_mine()) = 1, 'in my pages';
  -- follow, then a post from the member as the band
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', x::text, true);
  perform creator_follow(a, true);
  ok := false; begin perform creator_post(a, 'not me'); exception when others then ok := true; end; assert ok, 'a stranger cannot post as it';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', b::text, true);
  pid := creator_post(a, 'new single friday');
  assert (select meta -> 'creator' ->> 'name' = 'Pseudosky' from posts where id = pid), 'posted as the band';
  assert exists (select 1 from notifications where user_id = x and kind = 'creator_post' and link = '/post/' || pid), 'followers told';
  for n in 1..4 loop perform creator_post(a, 'again ' || n); end loop;
  assert (select count(*) from notifications where user_id = x and kind = 'creator_post') = 3, 'at most three a day';
  -- nobody can fake it
  insert into posts (school_id, author_id, kind, body, meta) values ((select school_id from profiles where id = b), b, 'text', 'fake', '{"creator":{"id":"x","name":"Someone"}}') returning id into pid;
  assert not (select meta ? 'creator' from posts where id = pid), 'stripped';
  -- a show from a member: theirs to edit, on the band's page; a stranger can't
  insert into events (school_id, host_user_id, created_by, title, starts_at, visibility, as_creator, creator_id) values ((select school_id from profiles where id = b), b, b, 'basement show', now() + interval '2 days', 'campus', true, a) returning id into pid;
  assert (select creator_card ->> 'name' = 'Pseudosky' from events where id = pid), 'the show is from the band';
  assert exists (select 1 from jsonb_array_elements(creator_page('pseudosky') -> 'shows') s where s ->> 'id' = pid::text), 'on its page';
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', x::text, true);
  ok := false; begin insert into events (school_id, host_user_id, created_by, title, starts_at, visibility, as_creator, creator_id) values ((select school_id from profiles where id = x), x, x, 'fake show', now() + interval '2 days', 'campus', true, a); exception when others then ok := true; end; assert ok, 'a stranger cannot add a show';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', b::text, true);
  -- leaving
  perform creator_people_answer(a, false);
  ok := false; begin perform creator_save('{"bio":"no"}', a); exception when others then ok := true; end; assert ok, 'gone';
  raise notice 'creator people: ok';
end $$;
rollback;
