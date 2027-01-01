-- booking pages (352): new kinds, blocks and the proof line are kept and checked, and a claimed page carries them over
begin;
do $$
declare adm uuid; stu uuid; sch uuid; d uuid; code text; j jsonb; ok boolean;
begin
  select user_id into adm from admins limit 1;
  select p.id, p.school_id into stu, sch from profiles p where p.school_id is not null and not exists (select 1 from creators c where c.user_id = p.id) and not exists (select 1 from admins a where a.user_id = p.id) limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated', 'aal', 'aal2')::text, true), set_config('request.jwt.claim.sub', adm::text, true);
  d := admin_creator_save(null, sch, '{"name":"DJ Testa","kind":"dj","handle":"dj.testa9","proof":" played for 2,500+ people ","page":{"sections":[{"id":"a","kind":"listen","title":"","items":[{"a":"set","url":"https://soundcloud.com/x/y"}]},{"id":"b","kind":"dates","title":"my dates"}]}}');
  assert (select proof = 'played for 2,500+ people' and jsonb_array_length(page -> 'sections') = 2 from creator_drafts where id = d), 'kept';
  assert (select x ->> 'proof' from jsonb_array_elements(admin_creators(sch, 'testa')) x) is not null, 'admin sees it';
  ok := false; begin perform admin_creator_save(d, sch, '{"name":"DJ Testa","page":{"sections":[{"id":"a","kind":"apply"}]}}'); exception when others then ok := sqlerrm = 'unknown block'; end; assert ok, 'club-only blocks stay on clubs';
  ok := false; begin perform admin_creator_save(d, sch, '{"name":"DJ Testa","page":{"sections":[{"id":"a","kind":"dates"},{"id":"b","kind":"dates"}]}}'); exception when others then ok := sqlerrm ilike '%only be on a page once%'; end; assert ok, 'one calendar';
  code := admin_creator_link(d) ->> 'code';
  perform set_config('request.jwt.claims', json_build_object('sub', stu, 'role', 'authenticated', 'aal', 'aal1')::text, true), set_config('request.jwt.claim.sub', stu::text, true);
  perform claim_creator(code);
  assert creator_page('dj.testa9') -> 'page' -> 'sections' -> 0 ->> 'kind' = 'listen', 'handed over';
  perform creator_save('{"kind":"hair","proof":"200+ cuts","page":{"sections":[]}}');
  assert creator_page('dj.testa9') ->> 'kind' = 'hair' and creator_page('dj.testa9') ->> 'proof' = '200+ cuts', 'saved';
  perform creator_save('{"bio":"hi"}');
  assert creator_page('dj.testa9') ->> 'proof' = '200+ cuts', 'left alone when not sent';
  ok := false; begin perform creator_save('{"kind":"wizard"}'); exception when others then ok := true; end; assert ok, 'unknown kind';
  raise notice 'booking pages: ok';
end $$;
rollback;
