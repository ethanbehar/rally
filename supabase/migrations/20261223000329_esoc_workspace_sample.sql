-- Entrepreneurship Society (the showcase club on the sample campus) gets a full officer workspace: three officers,
-- 25+ members spread across the ladder, two past events with attendance, an upcoming one with a half-done checklist
-- and a sign-up list, dues with some unpaid, a semester budget, two meeting notes, six officer tasks, an open poll
-- and a content calendar. Runs once (skips if the club already has workspace tasks).
do $$
declare demo uuid; o uuid; me uuid; tre uuid; soc uuid; th uuid; e_up uuid; e_p1 uuid; e_p2 uuid; d uuid; n1 uuid; pl uuid; mem uuid[]; i int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  select id into o from public.orgs where school_id = demo and name = 'Entrepreneurship Society';
  if o is null or exists (select 1 from public.org_tasks where org_id = o) then return; end if;
  perform set_config('rally.bypass', 'on', true);
  select user_id into me from public.org_members where org_id = o and role = 'owner' and status = 'active' limit 1;
  if me is null then return; end if;

  -- 25+ members: top up from the sample campus's own people
  insert into public.org_members (org_id, user_id, role, status, joined_at)
    select o, p.id, 'member', 'active', now() - (20 + (row_number() over (order by p.id)) * 4) * interval '1 day'
    from public.profiles p where p.school_id = demo and p.school_email like 'demo.%' and p.deleted_at is null
      and not exists (select 1 from public.org_members m where m.org_id = o and m.user_id = p.id)
    order by p.id limit greatest(0, 27 - (select count(*) from public.org_members where org_id = o and status = 'active')::int)
  on conflict do nothing;
  select array_agg(user_id order by (role = 'owner') desc, (role = 'officer') desc, joined_at) into mem from public.org_members where org_id = o and status = 'active';
  -- three officers: the president, a treasurer and a social chair
  tre := mem[2]; soc := mem[3];
  update public.org_members set role = 'officer', title = 'treasurer', handles_money = true where org_id = o and user_id = tre;
  update public.org_members set role = 'officer', title = 'social chair' where org_id = o and user_id = soc;
  update public.org_members set role = 'member', title = null where org_id = o and role = 'officer' and user_id not in (tre, soc);
  select id into th from public.threads where org_id = o and not officers_only order by created_at limit 1;

  -- two past events with attendance, one coming up
  insert into public.events (school_id, org_id, title, description, starts_at, ends_at, location_name, created_by)
    values (demo, o, 'Kickoff meeting', 'meet the e-board, hear the plan for the semester, eat pizza.', now() - interval '30 days', now() - interval '30 days' + interval '90 minutes', 'Union 3606', me) returning id into e_p2;
  insert into public.events (school_id, org_id, title, description, starts_at, ends_at, location_name, created_by)
    values (demo, o, 'Founder fireside', 'an alum on what the first year of a company is really like.', now() - interval '9 days', now() - interval '9 days' + interval '90 minutes', 'the incubator', me) returning id into e_p1;
  insert into public.events (school_id, org_id, title, description, starts_at, ends_at, location_name, capacity, signup_required, signups_close_at, free_note, created_by)
    values (demo, o, 'Pitch night', 'three minutes, one idea, real judges. sign up to pitch or come watch.', now() + interval '6 days', now() + interval '6 days' + interval '2 hours', 'DCC 308', 60, true, now() + interval '5 days', 'free pizza', me) returning id into e_up;
  update public.events set thanked_at = now() where id in (e_p1, e_p2);
  -- who came: the first eight to both, the next seven to one, the rest to neither (so the ladder has every rung)
  for i in 1 .. coalesce(array_length(mem, 1), 0) loop
    if i <= 15 then insert into public.event_rsvps (event_id, user_id, status, checked_in_at) values (e_p2, mem[i], 'going', now() - interval '30 days' + interval '10 minutes') on conflict do nothing; end if;
    if i <= 8 or i between 16 and 18 then insert into public.event_rsvps (event_id, user_id, status, checked_in_at) values (e_p1, mem[i], 'going', case when i <= 8 then now() - interval '9 days' + interval '5 minutes' end) on conflict do nothing; end if;
    if i <= 14 then insert into public.event_rsvps (event_id, user_id, status) values (e_up, mem[i], 'going') on conflict do nothing; end if;
    if i between 4 and 13 then insert into public.event_signups (event_id, user_id, note, first_time) values (e_up, mem[i], case i % 3 when 0 then 'pitching' when 1 then 'watching' else 'pitching with a cofounder' end, i > 9) on conflict do nothing; end if;
  end loop;
  insert into public.event_ratings (event_id, user_id, stars) select e_p1, mem[g], case when g % 3 = 0 then 4 else 5 end from generate_series(1, least(6, array_length(mem, 1))) g on conflict do nothing;

  -- the upcoming event's checklist, half done
  insert into public.org_tasks (org_id, title, owner_id, due_on, event_id, done_at, done_by, position, created_by) values
    (o, 'book DCC 308', soc, current_date - 8, e_up, now() - interval '9 days', soc, 1, me),
    (o, 'confirm the judges', me, current_date + 1, e_up, null, null, 2, me),
    (o, 'post it on rally', me, current_date - 5, e_up, now() - interval '5 days', me, 3, me),
    (o, 'make the flyer', soc, current_date - 4, e_up, now() - interval '4 days', soc, 4, me),
    (o, 'order pizza', tre, current_date + 4, e_up, null, null, 5, me),
    (o, 'print the score sheets', tre, current_date - 1, e_up, now() - interval '1 day', tre, 6, me),
    (o, 'test the projector', soc, current_date + 6, e_up, null, null, 7, me),
    (o, 'open check-in at the door', null, current_date + 6, e_up, null, null, 8, me);
  -- six officer tasks of their own
  insert into public.org_tasks (org_id, title, owner_id, due_on, done_at, done_by, position, created_by) values
    (o, 'email the Severino Center about sponsoring', me, current_date + 3, null, null, 10, me),
    (o, 'submit the spring budget', tre, current_date + 12, null, null, 11, me),
    (o, 'update the constitution', null, null, null, null, 12, me),
    (o, 'renew the club with the Union', me, current_date - 2, null, null, 13, me),
    (o, 'plan the spring retreat', soc, current_date + 20, null, null, 14, me),
    (o, 'order club shirts', tre, current_date - 10, now() - interval '11 days', tre, 15, me);

  -- dues, some unpaid
  select id into d from public.org_dues where org_id = o order by created_at desc limit 1;
  if d is null then insert into public.org_dues (org_id, title, amount_cents, due_at, created_by) values (o, 'Spring dues', 2000, current_date + 14, me) returning id into d; end if;
  insert into public.org_dues_payments (dues_id, user_id, method, marked_by)
    select d, mem[g], case when g % 4 = 0 then 'cash' else 'venmo' end, tre from generate_series(1, coalesce(array_length(mem, 1), 0)) g where g % 5 <> 4 on conflict do nothing;

  -- the semester's budget
  insert into public.org_ledger (org_id, kind, amount_cents, category, note, paid_by, on_date, status, created_by, event_id) values
    (o, 'income', 120000, 'union budget', 'fall allocation', tre, current_date - 110, 'recorded', tre, null),
    (o, 'income', 48000, 'dues', 'fall dues', tre, current_date - 95, 'recorded', tre, null),
    (o, 'income', 18000, 'sponsor', 'Severino Center', me, current_date - 20, 'recorded', me, null),
    (o, 'expense', 31200, 'food', 'kickoff pizza', tre, current_date - 30, 'recorded', tre, e_p2),
    (o, 'expense', 18900, 'printing', 'banner and stickers', soc, current_date - 41, 'approved', soc, null),
    (o, 'expense', 24250, 'venue', 'fireside room and AV', me, current_date - 10, 'recorded', me, e_p1),
    (o, 'expense', 4250, 'food', 'snacks for the fireside', soc, current_date - 9, 'requested', soc, e_p1);

  -- two meeting notes; the first one's action item is a task
  insert into public.org_notes (org_id, kind, title, body, decisions, held_on, attendee_ids, author_id)
    values (o, 'meeting', 'e-board sync', 'walked through pitch night: judges, food, the room. budget is on track for the semester.', 'cap sign-ups at 60. three judges, one of them an alum.', current_date - 3, array[me, tre, soc], tre) returning id into n1;
  insert into public.org_tasks (org_id, title, owner_id, due_on, note_id, position, created_by) values (o, 'ask alumni relations for a third judge', me, current_date + 2, n1, 20, tre);
  insert into public.org_notes (org_id, kind, title, body, decisions, held_on, attendee_ids, author_id)
    values (o, 'meeting', 'semester planning', 'three big events and two socials. recruiting push in the first two weeks.', 'pitch night is the headline event.', current_date - 40, array[me, tre, soc], me);

  -- an open poll in the club's chat
  if th is not null then
    insert into public.polls (thread_id, question, options, multi, created_by, closes_at) values (th, 'which night for the spring retreat?', array['fri mar 5', 'sat mar 6', 'fri mar 12'], false, me, now() + interval '3 days') returning id into pl;
    insert into public.poll_votes (poll_id, user_id, option_idx) select pl, mem[g], g % 3 from generate_series(4, least(17, array_length(mem, 1))) g on conflict do nothing;
  end if;

  -- the content calendar for pitch night
  insert into public.org_content (org_id, event_id, title, kind, due_on, owner_id, posted_at, created_by) values
    (o, e_p1, 'fireside recap', 'post', current_date - 7, soc, now() - interval '7 days', me),
    (o, e_up, 'pitch night flyer', 'flyer', current_date + 1, soc, null, me),
    (o, e_up, 'meet the judges', 'story', current_date + 3, soc, null, me),
    (o, e_up, 'day-of reminder', 'story', current_date + 6, me, null, me),
    (o, e_up, 'winners', 'reel', current_date + 7, soc, null, me);
  update public.orgs set ws_started = true where id = o;
end $$;
