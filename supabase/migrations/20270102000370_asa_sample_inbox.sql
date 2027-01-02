-- A few questions in the African Students Association's inbox at Rally U, so its officers' inbox has something in it to look at.
-- Sample people at the hidden school only. Running it again adds nothing.
do $$
declare club uuid; who uuid[]; boss uuid; q text[][] := array[
  ['do you have to be african to join? my roommate and i really want to come', ''],
  ['is there a fee for the spring showcase or is it free for members?', ''],
  ['hi! i missed the first meeting, can i still join the dance team?', 'yes! practice is open to everyone for the next two weeks. come wednesday at 7 and wear something you can move in'],
  ['what time does the cook-off start, and can i bring a friend from another school?', 'doors open at 5 and friends are always welcome'],
  ['we run the caribbean club and would love to do an event together this semester. who should we talk to?', '']];
begin
  select g.id into club from public.orgs g join public.schools s on s.id = g.school_id where s.name = 'Rally University' and g.name = 'African Students Association' limit 1;
  if club is null or exists (select 1 from public.org_inbox where org_id = club) then return; end if;
  select array_agg(x.id order by x.id) into who from (select p.id from public.profiles p join public.orgs g on g.id = club and g.school_id = p.school_id where not exists (select 1 from public.org_members m where m.org_id = club and m.user_id = p.id and m.role <> 'member') order by p.id limit 5) x;
  select m.user_id into boss from public.org_members m where m.org_id = club and m.role <> 'member' order by (m.role = 'owner') desc limit 1;
  if coalesce(array_length(who, 1), 0) = 0 then return; end if;
  for i in 1 .. array_length(q, 1) loop
    insert into public.org_inbox (org_id, from_user, body, reply, replied_by, replied_at, created_at)
    values (club, who[1 + (i - 1) % array_length(who, 1)], q[i][1], nullif(q[i][2], ''), case when q[i][2] <> '' then boss end, case when q[i][2] <> '' then now() - make_interval(hours => i * 9) end, now() - make_interval(hours => i * 11));
  end loop;
end $$;
