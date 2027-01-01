-- a draft is only for the people who can edit the page
begin;
do $$
declare o uuid; a uuid; x uuid; ok boolean;
begin
  select org_id, user_id into o, a from org_members where role in ('owner', 'officer') and status = 'active' limit 1;
  select id into x from profiles p where deleted_at is null and not exists (select 1 from org_members where org_id = o and user_id = p.id) and not exists (select 1 from admins where user_id = p.id) limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', a::text, true);
  perform page_draft_save('org', o, '{"about":"new"}');
  assert page_draft('org', o) ->> 'about' = 'new', 'saved';
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', x::text, true);
  assert page_draft('org', o) is null, 'not theirs to read';
  ok := false; begin perform page_draft_save('org', o, '{"about":"no"}'); exception when others then ok := true; end; assert ok, 'or write';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', a::text, true);
  perform page_draft_save('org', o, null); assert page_draft('org', o) is null, 'gone once published';
  raise notice 'page drafts: ok';
end $$;
rollback;
