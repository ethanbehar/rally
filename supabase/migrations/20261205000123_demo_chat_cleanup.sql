-- After the sample people moved to their own school: chats that crossed between a real student and a sample person.
-- Real students come out of sample-campus chats, and a direct message left with only one person in it (talking
-- to yourself, once the sample person was gone) is removed along with its messages.
do $$
declare demo uuid;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  perform set_config('rally.bypass', 'on', true);
  delete from public.thread_members tm using public.threads t, public.profiles p
   where tm.thread_id = t.id and t.school_id = demo and t.kind in ('dm', 'group') and p.id = tm.user_id and p.school_id <> demo;
  delete from public.threads t
   where t.kind = 'dm' and (select count(*) from public.thread_members m where m.thread_id = t.id) < 2;
  delete from public.threads t
   where t.kind = 'group' and not t.project and t.org_id is null and t.home_id is null and t.event_id is null and t.class_year is null
     and not exists (select 1 from public.thread_members m where m.thread_id = t.id);
end $$;
