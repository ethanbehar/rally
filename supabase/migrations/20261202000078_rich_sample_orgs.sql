-- Fuller sample clubs to test the officer side on: logos, designed pages, real-feeling member lists, busy chats,
-- past events with attendance (so club stats have history), upcoming events, announcements, and a campus
-- newspaper. Ethan helps run a few of them. All of it hangs off the demo accounts, so remove_demo_data() still
-- takes it out.
create or replace function public.seed_rich_orgs() returns void
language plpgsql security definer set search_path = public as $$
declare
  sch uuid; ppl uuid[]; n int; me uuid; o record; og uuid; gen uuid; offc uuid; ev uuid; i int; j int; k int := 0;
  base text := 'https://rallyu.app/demo/'; t0 timestamptz := now(); line text;
  d0 timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
begin
  select id into sch from public.schools where short_name = 'RPI';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%';
  n := coalesce(cardinality(ppl), 0);
  if sch is null or n < 10 then return; end if;
  select id into me from public.profiles where lower(school_email) = 'behare2@rpi.edu';

  -- the campus paper
  if not exists (select 1 from public.orgs where slug = 'demo-poly') then
    insert into public.orgs (school_id, name, slug, initials, category, kind, color, tagline, status, created_by, news_cat, created_at, logo_path)
    values (sch, 'The Polytechnic', 'demo-poly', 'TP', 'media', 'official', '#2E2A28', 'RPI''s student paper since 1885', 'active', ppl[14], 'press', t0 - interval '400 days', base || 'logos/poly.svg');
  end if;

  for o in select * from (values
    ('rocket', 'logos/rocket.jpg', 'river.jpg', array['sunset.jpg','tree.jpg','street.jpg'],
      'We design, build and fly high-power rockets. New members start on a level 1 build in their first semester, no experience needed.',
      'join a build night', 'vice president',
      array['Static fire test','Level 1 build night','Launch day at the farm'], array['Spring launch planning','Avionics workshop'], 'JEC 4107',
      array['motor order went in, should land thursday','who has the key to the shop this week','me, grabbing it after 2','nose cone print came out clean','bring gloves saturday, it''s supposed to be 30 degrees','can someone pick up epoxy from the hardware store','I can, venmo me','new members: welcome!! build nights are tues 7pm'],
      array['Launch is on for Saturday','Shop hours change'], array['Carpools leave the Union at 8am. Dress warm, bring water. Sign up in the event so we know how many cars.','The shop is open Tues and Thurs 6 to 10 for the rest of the semester.'], 0.78),
    ('esoc', 'logos/esoc.jpg', 'peoples.jpg', array['concert.jpg','jump.jpg'],
      'For anyone who wants to build something. Weekly founder talks, pitch nights, and a demo day every spring with real investors in the room.',
      'come to pitch night', 'treasurer',
      array['Founder fireside: Troy startups','Idea speed dating','Pitch practice'], array['Pitch night','Demo day kickoff'], 'Lally 102',
      array['who''s bringing the projector adapter','I''ve got it','got 3 more founders confirmed for the panel','pizza order is in, 6 large','can we do pitch practice before thanksgiving','yes, monday works','someone posted the flyer in the union yet?'],
      array['Pitch night signups are open','Demo day is set'], array['Five minutes, three slides, real feedback. Signups close Friday.','April 18 in EMPAC. Teams start meeting in January.'], 0.64),
    ('poly', 'logos/poly.svg', 'street.jpg', array['leaves.jpg','pumpkin.jpg'],
      'RPI''s student newspaper since 1885. We publish every Wednesday. Writers, photographers and editors all welcome, no experience needed.',
      'write for us', 'editor',
      array['Writers meeting','Photo desk training','Layout night'], array['Writers meeting','Open house'], 'Union 3602',
      array['budget for this week is in the doc','i''ll take the senate story','photos from the game are up','layout starts at 8, bring snacks','who''s editing sports','me','print run is moved to thursday'],
      array['We''re hiring editors','Print schedule'], array['News, features and sports editor spots are open for spring. Write to us in the app.','The paper comes out every Wednesday morning in the Union and online.'], 0.7),
    ('offbeat', 'logos/offbeat.svg', 'concert.jpg', array['jump.jpg','sunset.jpg'],
      'Co-ed a cappella. We sing pop, oldies and the occasional sea shanty. Auditions every semester, everyone gets a callback email.',
      'audition', null,
      array['Fall concert','Open rehearsal','Caroling at the Union'], array['Winter show','Spring auditions'], 'West Hall Auditorium',
      array['tracks for the new arrangement are up','altos, can we do a sectional sunday','yes 4pm','who has the pitch pipe','concert tickets sold out!!','we need someone on lights'],
      array['Winter show tickets','Spring auditions'], array['Tickets go on sale Monday. $5 at the door, free for members.','Sign up for a slot. Prepare 30 seconds of any song.'], 0.88),
    ('board', 'logos/board.svg', 'cheesecake.jpg', array['tree.jpg'],
      'Every Friday night in the Union. 200+ games, from quick party games to six-hour strategy marathons. Just show up.',
      'come friday', null,
      array['Friday game night','Catan tournament','Game night'], array['Friday game night','Finals week chill night'], 'Union 3606',
      array['new copy of wingspan came in','catan bracket is posted','who left their dice','me sorry','snacks this week?','i''ll grab chips'],
      array['Catan tournament results','We bought new games'], array['Congrats to Kai, three-time champion. Rematch next month.','Wingspan, Cascadia and Root are on the shelf now.'], 0.52),
    ('outing', 'logos/outing.svg', 'river.jpg', array['leaves.jpg','sunset.jpg','tree.jpg'],
      'Hikes, climbs, paddling and sunrise trips. We lend gear, so you just need shoes. Trips every weekend the weather allows.',
      'see trips', null,
      array['Sunrise hike at Poestenkill','Climbing gym night','Fall foliage trip'], array['Snowshoe trip','Gear swap'], 'Union front steps',
      array['trip list is up for saturday','is there room in the van','2 seats left','bring layers, summit is windy','the gear room has 6 pairs of snowshoes'],
      array['Snowshoe trip signups','Gear swap'], array['Ten spots, gear provided. Beginners welcome.','Bring outdoor gear you don''t use, take what you need.'], 0.74)
  ) as v(k, logo, banner, gallery, about, cta, ethan_title, past, upcoming, place, chat, ann_t, ann_b, show) loop
    k := k + 1;
    select id into og from public.orgs where slug = 'demo-' || o.k;
    if og is null then continue; end if;
    if exists (select 1 from public.events where org_id = og and title = o.past[1]) then continue; end if;  -- already seeded
    update public.orgs set logo_path = base || o.logo, about = o.about,
      page = jsonb_build_object('banner_path', base || o.banner, 'cta_label', o.cta, 'gallery', (select jsonb_agg(base || g) from unnest(o.gallery) g),
        'links', jsonb_build_array(jsonb_build_object('label', 'instagram', 'url', 'https://instagram.com/rpi')))
     where id = og;

    -- members: most of the demo people, a different slice for each club
    for i in 1..(n - 3 + (k % 3)) loop
      insert into public.org_members (org_id, user_id, joined_at)
      values (og, ppl[((i + k * 4) % n) + 1], t0 - ((i * 9 + k) || ' days')::interval)
      on conflict (org_id, user_id) do nothing;
    end loop;
    update public.org_members set role = 'officer', title = 'events chair' where org_id = og and user_id = ppl[((k * 5) % n) + 1] and role = 'member';
    if me is not null and o.ethan_title is not null then
      insert into public.org_members (org_id, user_id, role, title) values (og, me, 'officer', o.ethan_title)
      on conflict (org_id, user_id) do update set role = 'officer', title = excluded.title, status = 'active';
    end if;

    -- chats
    select id into gen from public.threads where org_id = og and name = 'general' limit 1;
    if gen is null then insert into public.threads (school_id, kind, name, org_id, created_by) values (sch, 'org_channel', 'general', og, ppl[1]) returning id into gen; end if;
    select id into offc from public.threads where org_id = og and officers_only limit 1;
    if offc is null then insert into public.threads (school_id, kind, name, org_id, officers_only, created_by) values (sch, 'org_channel', 'officers', og, true, ppl[1]) returning id into offc; end if;
    insert into public.thread_members (thread_id, user_id) select gen, m.user_id from public.org_members m where m.org_id = og and m.status = 'active' on conflict do nothing;
    insert into public.thread_members (thread_id, user_id) select offc, m.user_id from public.org_members m where m.org_id = og and m.role in ('owner', 'officer') on conflict do nothing;
    i := 0;
    foreach line in array o.chat loop
      i := i + 1;
      insert into public.messages (thread_id, sender_id, body, created_at)
      values (gen, (select user_id from public.org_members where org_id = og and status = 'active' and user_id <> coalesce(me, ppl[1]) order by user_id offset (i * 3) % 8 limit 1), line,
              t0 - ((cardinality(o.chat) - i) * 47 + 20 || ' minutes')::interval);
    end loop;
    insert into public.messages (thread_id, sender_id, body, created_at) values
      (offc, (select created_by from public.orgs where id = og), 'can we nail down the budget before next week', t0 - interval '1 day'),
      (offc, ppl[((k * 5) % n) + 1], 'I''ll put numbers in a doc tonight', t0 - interval '22 hours');
    update public.threads set last_message_at = t0 - interval '20 minutes' where id = gen;
    update public.threads set last_message_at = t0 - interval '22 hours' where id = offc;

    -- past events with who said they'd go and who actually came; turnout varies a bit around the club's usual
    for i in 1..cardinality(o.past) loop
      insert into public.events (school_id, org_id, host_user_id, title, description, starts_at, ends_at, location_name, cover_path, created_by, created_at)
      values (sch, og, null, o.past[i], o.about, d0 - ((i * 9 + k) || ' days')::interval + interval '19 hours', d0 - ((i * 9 + k) || ' days')::interval + interval '21 hours',
              o.place, base || (array['concert.jpg','jump.jpg','sunset.jpg','street.jpg','tree.jpg','leaves.jpg'])[((i + k) % 6) + 1],
              (select created_by from public.orgs where id = og), d0 - ((i * 9 + k + 10) || ' days')::interval)
      returning id into ev;
      j := 0;
      insert into public.event_rsvps (event_id, user_id, status, checked_in_at, created_at)
      select ev, m.user_id, 'going',
             case when ((row_number() over (order by m.user_id))::numeric * 0.37 + i * 0.11 + k * 0.07) % 1 < o.show - (i - 2) * 0.06
                  then d0 - ((i * 9 + k) || ' days')::interval + interval '19 hours 10 minutes' end,
             d0 - ((i * 9 + k + 3) || ' days')::interval
        from public.org_members m where m.org_id = og and m.status = 'active' and m.user_id <> coalesce(me, ppl[1])
       order by m.user_id limit 8 + ((i * 3 + k) % 7)
      on conflict do nothing;
      -- a few people from outside the club came too
      insert into public.event_rsvps (event_id, user_id, status, checked_in_at, created_at)
      select ev, p, 'going', case when (array_position(ppl, p) % 2) = 0 then d0 - ((i * 9 + k) || ' days')::interval + interval '19 hours 20 minutes' end, d0 - ((i * 9 + k + 1) || ' days')::interval
        from unnest(ppl) p where not exists (select 1 from public.org_members m where m.org_id = og and m.user_id = p)
      on conflict do nothing;
    end loop;
    for i in 1..cardinality(o.upcoming) loop
      insert into public.events (school_id, org_id, title, description, starts_at, ends_at, location_name, cover_path, created_by, created_at)
      values (sch, og, o.upcoming[i], o.about, d0 + ((i * 4 + k % 3) || ' days')::interval + interval '19 hours', d0 + ((i * 4 + k % 3) || ' days')::interval + interval '21 hours',
              o.place, base || (array['concert.jpg','jump.jpg','sunset.jpg','street.jpg','tree.jpg','leaves.jpg'])[((i + k + 2) % 6) + 1],
              (select created_by from public.orgs where id = og), t0 - interval '2 days')
      returning id into ev;
      insert into public.event_rsvps (event_id, user_id, status, created_at)
      select ev, m.user_id, (case when row_number() over (order by m.user_id) % 4 = 0 then 'saved' else 'going' end)::public.rsvp_status, t0 - interval '1 day'
        from public.org_members m where m.org_id = og and m.status = 'active' and m.user_id <> coalesce(me, ppl[1])
       order by m.user_id limit 6 + i * 2
      on conflict do nothing;
    end loop;

    -- announcements
    for i in 1..cardinality(o.ann_t) loop
      insert into public.posts (school_id, org_id, author_id, kind, title, body, news_cat, created_at)
      values (sch, og, (select created_by from public.orgs where id = og), case when o.k = 'poly' then 'news' else 'text' end::public.post_kind,
              o.ann_t[i], o.ann_b[i], case when o.k = 'poly' then 'press' end, t0 - ((i * 2 + k) || ' days')::interval);
    end loop;
  end loop;
end $$;
revoke all on function public.seed_rich_orgs() from public, anon, authenticated;

select public.seed_rich_orgs();

-- if Ethan signs up later (or again), he gets his officer spots back
create or replace function public.rich_orgs_officer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.school_email) = 'behare2@rpi.edu' then
    insert into public.org_members (org_id, user_id, role, title)
    select o.id, new.id, 'officer', t.title from public.orgs o
      join (values ('demo-rocket', 'vice president'), ('demo-esoc', 'treasurer'), ('demo-poly', 'editor')) t(slug, title) on t.slug = o.slug
    on conflict (org_id, user_id) do nothing;
    insert into public.thread_members (thread_id, user_id)
    select t.id, new.id from public.threads t join public.orgs o on o.id = t.org_id where o.slug in ('demo-rocket', 'demo-esoc', 'demo-poly')
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists profiles_rich_orgs on public.profiles;
create trigger profiles_rich_orgs after insert on public.profiles for each row execute function public.rich_orgs_officer();
