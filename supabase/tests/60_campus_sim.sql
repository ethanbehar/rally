-- the campus simulator: the team sees it while it's off, students only once it's on
begin;
do $$
declare a uuid; st uuid; s uuid; ok boolean;
begin
  select id, school_id into st, s from profiles p where deleted_at is null and school_id is not null and not exists (select 1 from admins where user_id = p.id) limit 1;
  update schools set sim_url = 'https://example.com', sim_on = false where id = s;
  perform set_config('request.jwt.claims', json_build_object('sub', st, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', st::text, true);
  assert campus_sim() is null, 'hidden while off';
  ok := false; begin perform set_campus_sim(s, true); exception when others then ok := true; end; assert ok, 'a student can''t switch it on';
  update schools set sim_on = true where id = s;
  assert campus_sim() ->> 'url' = 'https://example.com', 'there once on';
  raise notice 'campus sim: ok';
end $$;
rollback;
