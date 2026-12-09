-- Samples for applications, on the hidden sample campus only.
-- 1. Student Senate, set up the way RPI's student government recruits: one application for senate seats, class
--    councils, the judicial board and committees; an interview; a final review. Ethan has applied and is through to
--    interviews with a time booked, so he can see the applicant side.
-- 2. Entrepreneurship Society (Ethan is president) is recruiting for the spring build program: an application, a coffee
--    chat, a pitch round and a final review, with applicants spread across them, officers' scores and notes, booked
--    times, and two decisions not sent yet, so the officer side has everything to look at.
do $$
declare
  demo uuid; me uuid; ppl uuid[]; n int; sen uuid; es uuid; cy uuid; a uuid; i int; k int; d0 timestamptz; offs uuid[]; free uuid[];
  base text := 'https://rallyu.app/demo/';
  why text[] := array[
    'i''ve been on my high school''s student council for three years and i want to keep doing it here. the shuttle schedule is the thing i''d fix first.',
    'i transferred in this fall and it took me a month to figure out where anything was. i want to make that easier for the next person.',
    'i''m a commuter and nobody in senate right now is. we need someone who knows what the parking situation is actually like.',
    'i sat in on two meetings this semester and kept wanting to raise my hand. figured i should just run.',
    'dining hours. that''s the platform. also i''m good at reading budgets, i do it for my job at the library.',
    'i run my dorm''s group chat for 80 people and somehow everyone listens to me. i want to do that for more people.',
    'i care a lot about mental health resources on campus and i want a seat at the table when the counseling budget gets decided.',
    'i''m in three clubs that all fight over the same rooms. i want to fix room booking.'];
  pitch text[] := array[
    'a marketplace for used lab equipment between research groups. i''ve already sold two oscilloscopes.',
    'an app that tells you which washing machines in your dorm are free. 40 people on the waitlist.',
    'i don''t have an idea yet. i want to join a team and build.',
    'meal-prep subscription run out of the campus kitchen, priced for students.',
    'a chrome extension that turns syllabi into calendar events. 300 users from one reddit post.',
    'tutoring matched by course and professor, not just subject.',
    'i built a parking-spot finder for the east lot in a weekend. want to take it further.',
    'thrift resale for move-out, picked up from dorms and sold back in august.'];
  notes text[] := array['strong. clear about why', 'great energy, a bit vague on time', 'already has users. move on', 'good fit for the builder track', 'not sure they read the time commitment', 'loved this one'];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  perform set_config('rally.bypass', 'on', true);
  select id into me from public.profiles where lower(school_email) = 'behare2@rpi.edu';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%' and school_id = demo and deleted_at is null;
  n := coalesce(cardinality(ppl), 0);
  if n < 16 then return; end if;
  d0 := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';

  -- ---------- Student Senate ----------
  select id into sen from public.orgs where school_id = demo and slug = 'student-senate';
  if sen is null then
    insert into public.orgs (school_id, name, slug, initials, category, kind, color, tagline, about, status, created_by, join_policy, listed)
    values (demo, 'Student Senate', 'student-senate', 'SS', 'campus', 'club', '#C4D6DD', 'the voice of Rally U students',
      'the elected body that speaks for students: we set the student activity budget, fund every club, and sit across the table from the administration on dining, housing, parking and anything else you bring us.',
      'active', ppl[1], 'open', true) returning id into sen;
  end if;
  insert into public.org_members (org_id, user_id, role, status, title)
  select sen, ppl[g.x], case when g.x = 1 then 'owner' when g.x <= 5 then 'officer' else 'member' end::public.member_role, 'active',
         (array['president', 'vice president', 'parliamentarian', 'secretary', 'treasurer'])[g.x]
    from generate_series(1, 12) g(x) on conflict do nothing;

  update public.orgs set page = replace($json${"accent": "#3D5C68", "bg": {"kind": "wash"}, "banners": ["$B/ev/conf2.jpg", "$B/ev/conf.jpg"],
    "tabs": [{"id": "home", "title": "home"}, {"id": "seats", "title": "seats & committees"}, {"id": "how", "title": "how to apply"}],
    "sections": [
      {"id": "sapp", "kind": "apply", "title": ""},
      {"id": "s1", "kind": "text", "title": "what we do", "body": "we set the student activity budget (about $2.1M a year), fund every club, and meet with the administration every month. senate meets mondays at 8 in the Union, and every meeting is open to anyone."},
      {"id": "s2", "kind": "subteams", "title": "where you could serve", "items": [
        {"a": "senate", "b": "votes on the budget, club recognition and every policy we take a position on", "c": "4 hrs a week · 6 seats open"},
        {"a": "class councils", "b": "run events for your year: ring premiere, class trips, senior week", "c": "2 hrs a week · 4 seats per class"},
        {"a": "judicial board", "b": "hears student conduct cases and appeals. training in january", "c": "3 hrs a week · 3 seats · no experience needed"},
        {"a": "facilities committee", "b": "dining hours, the shuttle, parking, study space", "c": "2 hrs a week · anyone can join"},
        {"a": "student life committee", "b": "mental health, housing, the first-year experience", "c": "2 hrs a week · anyone can join"}]},
      {"id": "s3", "kind": "goal", "title": "what we've funded this year", "items": [{"a": "club funding given out", "b": "184000", "c": "260000"}]},
      {"id": "s4", "kind": "events", "title": "coming up"},
      {"id": "s5", "kind": "team", "title": "the executive board", "items": [{"a": "Jordan Lee", "b": "president", "img": "$B/av/m2.jpg"}, {"a": "Priya Shah", "b": "vice president", "img": "$B/av/w3.jpg"}, {"a": "Marcus Reed", "b": "parliamentarian", "img": "$B/av/m7.jpg"}, {"a": "Elena Ruiz", "b": "treasurer", "img": "$B/av/w5.jpg"}]},
      {"id": "s6", "kind": "official", "title": "the official stuff", "body": "Student Senate is the elected student government of Rally University, recognized under the student constitution.", "items": [{"a": "faculty advisor", "b": "Dean of Students office · dos@rallyu.app"}, {"a": "constitution & bylaws", "b": "https://rallyu.app"}, {"a": "meeting minutes", "b": "https://rallyu.app"}]},
      {"id": "s7", "kind": "timeline", "title": "how it works", "tab": "how", "items": [{"a": "apply", "b": "one form for every seat and committee. pick as many as you like"}, {"a": "interview", "b": "15 minutes with two members of the exec board. you pick the time"}, {"a": "final review", "b": "the exec board decides together"}, {"a": "you hear back", "b": "everyone hears on the same day, in the app"}]},
      {"id": "s8", "kind": "faq", "title": "questions people ask", "tab": "how", "items": [{"a": "do i need experience?", "b": "no. most of us didn't have any"}, {"a": "can i apply to more than one seat?", "b": "yes. pick everything you're interested in on the form"}, {"a": "what if i don't get in?", "b": "committees are open to anyone, any time. come to a meeting"}]},
      {"id": "s9", "kind": "meetings", "title": "when we meet", "tab": "seats", "items": [{"a": "senate", "b": "mondays 8 pm", "c": "Union, senate chambers"}, {"a": "committees", "b": "every other wednesday", "c": "Union 3602"}]}
    ]}$json$, '$B', 'https://rallyu.app/demo')::jsonb where id = sen;

  if not exists (select 1 from public.org_cycles where org_id = sen) then
    insert into public.org_cycles (org_id, title, about, roles, questions, rounds, closes_at, state, announced, created_by)
    values (sen, 'spring 2027 seats & committees',
      'one application for every open seat. interviews are 15 minutes with two members of the exec board. everyone hears back on the same day.',
      array['senator · class of 2028', 'senator · class of 2029', 'senator · grad students', 'class council', 'judicial board', 'facilities committee', 'student life committee'],
      $j$[{"id": "q1", "q": "why do you want to serve?", "kind": "long", "required": true},
        {"id": "q2", "q": "what's one thing on campus you'd change first?", "kind": "long", "required": true},
        {"id": "q3", "q": "class year", "kind": "choice", "options": ["2027", "2028", "2029", "2030", "grad"], "required": true},
        {"id": "q4", "q": "anything else we should know?", "kind": "short", "required": false}]$j$::jsonb,
      $j$[{"id": "r0", "title": "application", "kind": "review"}, {"id": "r1", "title": "interview", "kind": "interview"}, {"id": "r2", "title": "final review", "kind": "review"}]$j$::jsonb,
      d0 + interval '12 days' + interval '23 hours 59 minutes', 'open', true, ppl[1]) returning id into cy;
    -- interview times: three evenings, 15 minutes each
    for k in 2 .. 4 loop
      for i in 0 .. 7 loop
        insert into public.org_interview_slots (cycle_id, round, starts_at, minutes, place, capacity, created_by)
        values (cy, 1, d0 + make_interval(days => k, hours => 18, mins => i * 15), 15, 'Union 3602', 1, ppl[2]);
      end loop;
    end loop;
    for i in 13 .. least(n, 24) loop
      insert into public.org_applications (cycle_id, org_id, user_id, answers, roles, round, shown_round, submitted_at)
      values (cy, sen, ppl[i], jsonb_build_object('q1', why[1 + i % 8], 'q2', why[1 + (i + 3) % 8], 'q3', (array['2027','2028','2029','2030'])[1 + i % 4]),
        array[(array['senator · class of 2028', 'class council', 'judicial board', 'facilities committee'])[1 + i % 4]],
        case when i % 3 = 0 then 1 else 0 end, case when i % 3 = 0 then 1 else 0 end, now() - make_interval(hours => i * 5))
      on conflict do nothing;
    end loop;
    if me is not null and not exists (select 1 from public.org_members where org_id = sen and user_id = me) then
      insert into public.org_applications (cycle_id, org_id, user_id, answers, roles, round, shown_round, submitted_at, message)
      values (cy, sen, me, jsonb_build_object('q1', 'i''ve started a music festival, a news org and a few other things here. i want to help the people who start things.', 'q2', 'make it easier for new clubs to get funded in their first semester.', 'q3', '2027'),
        array['senator · class of 2028', 'facilities committee'], 1, 1, now() - interval '3 days', 'loved your application. pick a time that works.')
      returning id into a;
      insert into public.org_interview_bookings (app_id, round, slot_id)
      select a, 1, s.id from public.org_interview_slots s where s.cycle_id = cy and s.round = 1 order by s.starts_at offset 2 limit 1;
    end if;
  end if;

  -- ---------- Entrepreneurship Society ----------
  select id into es from public.orgs where school_id = demo and name = 'Entrepreneurship Society';
  if es is not null and not exists (select 1 from public.org_cycles where org_id = es) then
    insert into public.org_cycles (org_id, title, about, roles, questions, rounds, closes_at, state, announced, created_by)
    values (es, 'spring build program 2027',
      '10 weeks, a team, a mentor and demo day in april. founders bring an idea; builders join a team. about 20 spots.',
      array['founder track', 'builder track', 'operations & events'],
      $j$[{"id": "q1", "q": "what do you want to build, or what kind of team do you want to join?", "kind": "long", "required": true},
        {"id": "q2", "q": "something you've made or started (a link is great)", "kind": "short", "required": false},
        {"id": "q3", "q": "can you give it 6 hours a week from jan 20 to apr 18?", "kind": "choice", "options": ["yes", "mostly", "not sure yet"], "required": true}]$j$::jsonb,
      $j$[{"id": "r0", "title": "application", "kind": "review"}, {"id": "r1", "title": "coffee chat", "kind": "interview"}, {"id": "r2", "title": "pitch round", "kind": "interview"}, {"id": "r3", "title": "final review", "kind": "review"}]$j$::jsonb,
      d0 + interval '9 days' + interval '23 hours 59 minutes', 'open', true, coalesce(me, ppl[1])) returning id into cy;
    select array_agg(user_id) into offs from public.org_members where org_id = es and role in ('officer', 'owner') and status = 'active';
    select array_agg(p order by p) into free from unnest(ppl) p where not exists (select 1 from public.org_members m where m.org_id = es and m.user_id = p) and p is distinct from me;
    for k in 1 .. 3 loop
      for i in 0 .. 5 loop
        insert into public.org_interview_slots (cycle_id, round, starts_at, minutes, place, capacity, created_by)
        values (cy, 1, d0 + make_interval(days => k, hours => 12, mins => i * 20), 20, 'Collab Café', 1, coalesce(me, ppl[1]));
      end loop;
    end loop;
    for i in 0 .. 3 loop
      insert into public.org_interview_slots (cycle_id, round, starts_at, minutes, place, capacity, created_by)
      values (cy, 2, d0 + make_interval(days => 6, hours => 19, mins => i * 30), 30, 'Lally 102', 1, coalesce(me, ppl[1]));
    end loop;
    for i in 1 .. least(coalesce(cardinality(free), 0), 15) loop
      -- 1–6 still on the application, 7–10 coffee chat, 11–12 pitch round, 13 final review, 14 accepted (not sent), 15 declined (not sent)
      k := case when i <= 6 then 0 when i <= 10 then 1 when i <= 12 then 2 else 3 end;
      insert into public.org_applications (cycle_id, org_id, user_id, answers, roles, round, shown_round, status, submitted_at, message)
      values (cy, es, free[i], jsonb_build_object('q1', pitch[1 + i % 8], 'q3', (array['yes', 'yes', 'mostly', 'not sure yet'])[1 + i % 4]) || case when i % 2 = 0 then jsonb_build_object('q2', 'https://rallyu.app') else '{}'::jsonb end,
        array[(array['founder track', 'builder track', 'founder track', 'operations & events'])[1 + i % 4]],
        k, case when i >= 14 then 3 else k end, case i when 14 then 'accepted' when 15 then 'declined' else 'active' end,
        now() - make_interval(hours => i * 7), case i when 14 then 'you''re in. kickoff is jan 20, 7 pm in Lally 102.' end)
      returning id into a;
      if offs is not null and (i % 3 <> 0 or k > 0) then
        insert into public.org_app_reviews (app_id, reviewer, score, note)
        select a, r, 2 + (i + j) % 4, case when j = 1 then notes[1 + i % 6] end from unnest(offs[1:2]) with ordinality t(r, j) on conflict do nothing;
      end if;
      if k in (1, 2) and i not in (10) then
        insert into public.org_interview_bookings (app_id, round, slot_id)
        select a, k, s.id from public.org_interview_slots s where s.cycle_id = cy and s.round = k
           and not exists (select 1 from public.org_interview_bookings b where b.slot_id = s.id) order by s.starts_at limit 1;
      end if;
    end loop;
    -- the page shows it, right under the links
    update public.orgs set page = jsonb_set(page, '{sections}', jsonb_insert(page -> 'sections', '{1}', '{"id": "eapp", "kind": "apply", "title": ""}'::jsonb))
     where id = es and jsonb_typeof(page -> 'sections') = 'array' and not exists (select 1 from jsonb_array_elements(page -> 'sections') x where x ->> 'kind' = 'apply');
  end if;
end $$;
