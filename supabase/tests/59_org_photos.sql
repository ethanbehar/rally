-- an org's photos channel: members make it once, everyone in the org is in it (muted), strangers can't
begin;
do $$
declare o uuid; a uuid; b uuid; x uuid; t uuid; ok boolean;
begin
  select m.org_id, (array_agg(m.user_id order by m.user_id))[1], (array_agg(m.user_id order by m.user_id))[2] into o, a, b from org_members m where m.status = 'active' group by m.org_id having count(*) >= 2 limit 1;
  select id into x from profiles p where deleted_at is null and not exists (select 1 from org_members where org_id = o and user_id = p.id) limit 1;
  assert o is not null and x is not null, 'needs an org with two people';
  delete from threads where org_id = o and (photos or name = 'photos');
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', x::text, true);
  ok := false; begin perform org_photos_channel(o); exception when others then ok := true; end; assert ok, 'members only';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', b::text, true);
  t := org_photos_channel(o); assert t = org_photos_channel(o), 'one each';
  assert (select count(*) from thread_members where thread_id = t) = (select count(*) from org_members where org_id = o and status = 'active'), 'everyone is in it';
  assert (select bool_and(muted) from thread_members where thread_id = t), 'quiet';
  raise notice 'org photos: ok';
end $$;
rollback;
