-- The sample applications arrive the way real ones would: Ethan gets the notifications an applicant and an officer
-- would have had (the sample was seeded straight into the tables, so none were sent).
do $$
declare demo uuid; me uuid; sen uuid; es uuid; cy uuid; b record;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  select id into me from public.profiles where lower(school_email) = 'behare2@rpi.edu';
  if demo is null or me is null then return; end if;
  select o.id, c.id into sen, cy from public.orgs o join public.org_cycles c on c.org_id = o.id where o.school_id = demo and o.slug = 'student-senate' limit 1;
  if cy is not null and exists (select 1 from public.org_applications where cycle_id = cy and user_id = me) and not exists (select 1 from public.notifications where user_id = me and link = '/apply/' || cy) then
    insert into public.notifications (user_id, kind, title, body, link, created_at) values
      (me, 'org_apply', 'you''re through to interview · Student Senate', 'pick an interview time', '/apply/' || cy, now() - interval '2 days');
    select s.starts_at into b from public.org_interview_bookings k join public.org_interview_slots s on s.id = k.slot_id
     join public.org_applications a on a.id = k.app_id where a.cycle_id = cy and a.user_id = me;
  end if;
  select o.id into es from public.orgs o where o.school_id = demo and o.name = 'Entrepreneurship Society';
  if es is not null and not exists (select 1 from public.notifications where user_id = me and link = '/org/apps/' || es) then
    insert into public.notifications (user_id, kind, title, body, link, created_at)
    select me, 'org_apply', coalesce(p.full_name, 'someone') || ' booked an interview', 'Entrepreneurship Society · ' || to_char(s.starts_at at time zone 'America/New_York', 'Dy Mon FMDD, FMHH12:MI am'), '/org/apps/' || es, now() - make_interval(hours => (row_number() over (order by s.starts_at))::int * 3)
      from public.org_interview_bookings k join public.org_interview_slots s on s.id = k.slot_id join public.org_applications a on a.id = k.app_id
      join public.profiles p on p.id = a.user_id join public.org_cycles c on c.id = a.cycle_id
     where c.org_id = es order by s.starts_at limit 3;
  end if;
end $$;
