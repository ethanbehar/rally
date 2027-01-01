-- the rally team opens and edits any school's unclaimed club page; nobody else can, and a claimed one stays its officers'
begin;
do $$
declare o uuid; r jsonb; adm uuid; stu uuid; ok boolean;
begin
  select a.user_id into adm from admins a limit 1;
  select p.id into stu from profiles p where not exists (select 1 from admins a where a.user_id = p.id) limit 1;
  select id into o from orgs where unclaimed and school_id is distinct from (select school_id from profiles where id = adm) limit 1;
  assert o is not null, 'needs an unclaimed club at another school';
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated', 'aal', 'aal2')::text, true), set_config('request.jwt.claim.sub', adm::text, true);
  r := admin_club_page(o);
  assert r -> 'org' ->> 'id' = o::text, 'opens';
  perform update_org_page(o, 'hello', 'about us', '{"sections":[{"id":"a","kind":"text","body":"hi"}],"instagram":"x"}');
  assert (select tagline = 'hello' and page ->> 'instagram' = 'x' from orgs where id = o), 'saved';
  perform org_top_save(o, '{"name":"New Name Here","category":"arts","logo_path":"orgs/x.jpg"}');
  assert (select name = 'New Name Here' and category = 'arts' and logo_path = 'orgs/x.jpg' from orgs where id = o), 'top saved';
  perform set_config('rally.bypass', 'off', true);
  perform set_config('request.jwt.claims', json_build_object('sub', stu, 'role', 'authenticated', 'aal', 'aal1')::text, true), set_config('request.jwt.claim.sub', stu::text, true);
  ok := false; begin perform update_org_page(o, 'no', '', '{}'); exception when others then ok := sqlerrm = 'officers only'; end; assert ok, 'a student cannot edit';
  ok := false; begin perform admin_club_page(o); exception when others then ok := true; end; assert ok, 'a student cannot open it this way';
  perform set_config('rally.bypass', 'on', true);
  perform set_config('rally.claim_ok', 'on', true);
  update orgs set unclaimed = false where id = o;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated', 'aal', 'aal2')::text, true), set_config('request.jwt.claim.sub', adm::text, true);
  ok := false; begin perform update_org_page(o, 'no', '', '{}'); exception when others then ok := sqlerrm = 'officers only'; end; assert ok, 'claimed: officers only';
  -- its own officer can change the picture, not the name; a student can change neither
  insert into org_members (org_id, user_id, role, status) values (o, stu, 'owner', 'active') on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', stu, 'role', 'authenticated', 'aal', 'aal1')::text, true), set_config('request.jwt.claim.sub', stu::text, true);
  perform org_top_save(o, '{"name":"Someone Else","logo_path":"orgs/y.jpg"}');
  assert (select name = 'New Name Here' and logo_path = 'orgs/y.jpg' from orgs where id = o), 'officer: logo yes, name no';
  delete from org_members where org_id = o and user_id = stu;
  ok := false; begin perform org_top_save(o, '{"logo_path":"z"}'); exception when others then ok := sqlerrm = 'officers only'; end; assert ok, 'student: no';
  raise notice 'admin open and edit: ok';
end $$;
rollback;
