-- Sample campus from the prototype: people, orgs, events, posts, tasks, deals, chats.
-- Everything hangs off accounts whose email starts with "demo." so it can all be taken out again
-- with:  select public.remove_demo_data();
-- Demo people can't sign in (no password, no inbox). Their tasks can't be claimed (no payment is held).

create or replace function public.remove_demo_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.deals where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.threads where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.orgs where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from auth.users where email like 'demo.%@rpi.edu';
end $$;

create or replace function public.seed_demo_data() returns void
language plpgsql security definer set search_path = public as $$
declare
  sch uuid; t0 timestamptz := now(); base text := 'https://rallyu.app/demo/';
  p record; o record; r record; th uuid; ev uuid; n int := 0;
  u jsonb := '{}'; og jsonb := '{}'; e jsonb := '{}';
  d0 timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
begin
  select id into sch from public.schools where short_name = 'RPI';
  if sch is null or exists (select 1 from public.profiles where school_email like 'demo.%') then return; end if;

  -- ---------- people ----------
  for p in select * from (values
    ('maya','Maya Rao','w0',2027,'mechanical engineering'), ('jordan','Jordan Lee','m0',2027,'computer science'),
    ('alex','Alex Park','m1',2026,'architecture'), ('priya','Priya Shah','w1',2028,'biology'),
    ('sam','Sam Torres','m2',2027,'business analytics'), ('devin','Devin Kim','m3',2028,'physics'),
    ('nadia','Nadia Khan','w20',2028,'mathematics'), ('kai','Kai Lin','m4',2027,'aerospace engineering'),
    ('lena','Lena Ortiz','w11',2029,'chemistry'), ('ren','Ren Tanaka','m12',2029,'computer science'),
    ('dana','Dana Kowalski','w21',2026,'environmental science'), ('theo','Theo Walsh','m5',2026,'aerospace engineering'),
    ('sofia','Sofia Reyes','w12',2028,'psychology'), ('leah','Leah Kim','w22',2026,'communication'),
    ('marcus','Marcus Turner','m13',2026,'applied physics'), ('noah','Noah Brooks','m14',2027,'civil engineering'),
    ('ana','Ana Ruiz','w23',2028,'biomedical engineering'), ('dev','Dev Kapoor','m15',2027,'electrical engineering'),
    ('jamiel','Jamie Lin','w9',2029,'games and simulation')
  ) as v(k, name, av, yr, major) loop
    n := n + 1;
    insert into auth.users (id, email) values (('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'demo.' || p.k || '@rpi.edu');
    update public.profiles set full_name = p.name, class_year = p.yr, major = p.major, avatar_path = base || 'av/' || p.av || '.jpg',
      onboarded = true, verified = true, verified_at = t0 where school_email = 'demo.' || p.k || '@rpi.edu';
    u := u || jsonb_build_object(p.k, ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0')));
  end loop;
  -- real Supabase wants these set on auth rows; the local test shim doesn't have the columns
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'aud') then
    execute $q$update auth.users set aud = 'authenticated', role = 'authenticated', instance_id = '00000000-0000-0000-0000-000000000000',
      email_confirmed_at = now(), created_at = now(), updated_at = now(), raw_app_meta_data = '{"provider":"email","providers":["email"]}', raw_user_meta_data = '{}',
      confirmation_token = '', recovery_token = '', email_change_token_new = '', email_change = ''
      where email like 'demo.%@rpi.edu'$q$;
  end if;

  -- ---------- orgs ----------
  for o in select * from (values
    ('rocket','Rensselaer Rocket Society','RR','tech','club','#b9f0f9','Rockets, built and launched by students','theo'),
    ('union','Union Programs','UP','campus','official','#b9f0f9','Events from the Union','maya'),
    ('pickle','Pickleball Club','PB','sports','club','#FFF0C4','Paddles provided, nobody''s good yet','jordan'),
    ('film','Film Photography Society','FP','arts','club','#EBD7C3','Darkroom nights and photo walks','leah'),
    ('board','Board Game Society','BG','games','club','#ffd5d8','200+ games, every friday night','devin'),
    ('outing','Outing Club','OC','outdoors','club','#DCE5D2','Hikes, climbs and sunrise trips','dana'),
    ('offbeat','Off-Beat A Cappella','OB','arts','club','#e3d9f3','We sing. Loudly.','priya'),
    ('ko','Kappa Omega','ΚΩ','greek','greek','#FFF0C4','Brotherhood and philanthropy','sam'),
    ('and','Alpha Nu Delta','ΑΝΔ','greek','greek','#ffd5d8','Sisterhood, service, dance marathon','sofia'),
    ('esoc','Entrepreneurship Society','ES','career','club','#DCE5D2','Build something, pitch something','sam'),
    ('run','Rensselaer Running Club','RC','sports','club','#b9f0f9','Any pace, most evenings','noah'),
    ('photo','Photo Club','PC','arts','club','#EBD7C3','Any camera, even your phone','leah'),
    ('ski','Ski & Snowboard','SS','sports','club','#b9f0f9','Night trips all winter','devin'),
    ('gamedev','Game Dev Club','GD','tech','club','#e3d9f3','Jams, tools and playtests','ren'),
    ('chess','Chess Club','CH','games','club','#e3d9f3','Open boards every tuesday','kai'),
    ('robotics','RPI Robotics','RB','tech','club','#b9f0f9','Competition bots, built from scratch','kai')
  ) as v(k, name, ini, cat, kind, color, tag, owner) loop
    insert into public.orgs (school_id, name, slug, initials, category, kind, color, tagline, status, created_by, logo_path, created_at)
    values (sch, o.name, 'demo-' || o.k, o.ini, o.cat, o.kind::public.org_kind, o.color, o.tag, 'active', (u ->> o.owner)::uuid,
      case when o.kind = 'official' then 'https://rallyu.app/icon-512.png' end,
      case when o.k in ('pickle', 'film', 'board') then t0 - interval '2 days' else t0 - interval '200 days' end)
    returning id into th;
    og := og || jsonb_build_object(o.k, th);
    insert into public.org_members (org_id, user_id, role, title) values (th, (u ->> o.owner)::uuid, 'owner', 'president');
    -- a handful of members each, picked by position so it is the same every time
    insert into public.org_members (org_id, user_id)
      select th, (kv.value #>> '{}')::uuid from jsonb_each(u) kv
      where kv.key <> o.owner and (hashtext(kv.key || o.k) % 3) = 0 on conflict do nothing;
  end loop;

  -- ---------- events ----------
  for r in select * from (values
    ('glow','run',null,'Midnight glow run','5k, any pace. Glow sticks and gatorade at the finish.', interval '4 days 23 hours 30 min','East Campus track','sunset',null),
    ('demos','rocket',null,'Night of Demos','Watch last year''s launch reel, then help us send one up.', interval '3 days 19 hours','Engineering Center','concert',null),
    ('trivia','union',null,'Trivia night at the Rathskeller','Teams of up to 5. Winners get a $100 dining credit. Free wings for the first 40.', interval '3 days 21 hours','the Rathskeller','peoples','free wings'),
    ('chess','chess',null,'Chess Club open night','All levels welcome. Boards provided, bring a friend.', interval '1 day 19 hours','Union 3606','leaves',null),
    ('costume','union',null,'Halloween costume party','Costume contest at 10. Best group costume wins $200.', interval '4 days 20 hours','Union Ballroom','costume',null),
    ('walk','photo',null,'Golden hour photo walk','Bring any camera, even your phone. We end at the overlook for the sunset.', interval '6 days 16 hours','the riverfront','river',null),
    ('pie','ko',null,'Pie a Brother for St. Jude','Philanthropy · $5 a pie, every dollar goes to St. Jude.', interval '3 days 12 hours','the Quad','pumpkin',null),
    ('ski','ski',null,'Learn to ski or snowboard','Free beginner lessons, no gear needed. Then come on a beginner night trip.', interval '2 days 18 hours','Union pre-function lounge','tree',null),
    ('jam','gamedev',null,'Weekend game jam','48 hours, teams of 1–4, theme drops friday night. Snacks the whole time. First jam? Perfect.', interval '4 days 18 hours','CS building','street','free snacks'),
    ('marathon','and',null,'Alpha Nu Delta dance marathon','Six hours of dancing for the children''s hospital.', interval '5 days 18 hours','the Armory','concert',null),
    ('bbq','ko',null,'Greek week bbq','Open to everyone: burgers, lawn games, and a cornhole bracket.', interval '5 days 13 hours','''86 Field','jump','free food'),
    ('summit','esoc',null,'Fall founders summit','Workshops, an alumni founder keynote and a certificate for everyone who comes.', interval '6 days 12 hours','Union Theater','peoples','refreshments'),
    ('hike','outing',null,'Sunset hike up Prospect Park','Easy 2-mile loop, back before dinner. Headlamps provided.', interval '6 days 16 hours 30 min','meet at the Union','sunset',null),
    ('soccer',null,'jordan','pickup soccer','Bring a light and a dark shirt.', interval '1 day 17 hours','the ''86 field','jump',null),
    ('pickle','pickle',null,'Open play','Paddles provided. Every level, we''re all bad at it.', interval '3 days 17 hours','''86 field courts','jump',null)
  ) as v(k, org, host, title, body, in_, place, img, free) loop
    insert into public.events (school_id, org_id, host_user_id, title, description, starts_at, location_name, lat, lng, cover_path, free_note, created_by, created_at)
    values (sch, (og ->> r.org)::uuid, (u ->> r.host)::uuid, r.title, r.body, d0 + r.in_, r.place,
      42.7302 + ((hashtext(r.k) % 40) / 10000.0), -73.6788 + ((hashtext(r.k || 'x') % 40) / 10000.0), base || r.img || '.jpg', r.free,
      coalesce((u ->> r.host)::uuid, (select created_by from public.orgs where id = (og ->> r.org)::uuid)), t0 - (random() * interval '6 hours'))
    returning id into ev;
    e := e || jsonb_build_object(r.k, ev);
    insert into public.event_rsvps (event_id, user_id, status)
      select ev, (kv.value #>> '{}')::uuid, case when hashtext(kv.key || r.k) % 2 = 0 then 'going' else 'saved' end::public.rsvp_status
      from jsonb_each(u) kv where (hashtext(r.k || kv.key) % 5) < 3;
  end loop;
  insert into public.event_updates (event_id, body, created_by) values
    ((e ->> 'glow')::uuid, 'we moved to the ''86 field. the track is closed for resurfacing, same time.', (u ->> 'noah')::uuid),
    ((e ->> 'trivia')::uuid, 'team sign-ups at the door from 8:30. solo? we''ll put you on a team.', (u ->> 'maya')::uuid);
  insert into public.comments (target_type, target_id, author_id, body) values
    ('event', (e ->> 'trivia')::uuid, (u ->> 'jordan')::uuid, 'we need a fourth, who''s in'),
    ('event', (e ->> 'trivia')::uuid, (u ->> 'priya')::uuid, 'last time the music round destroyed us'),
    ('event', (e ->> 'hike')::uuid, (u ->> 'lena')::uuid, 'is this ok for someone who has never hiked');

  -- ---------- posts ----------
  insert into public.posts (school_id, org_id, author_id, kind, title, body, image_paths, created_at) values
    (sch, (og ->> 'union')::uuid, null, 'news', 'Spring registration opens Monday at 8 AM', 'hey everyone! check your registration time in the student portal and clear any advising holds before monday. stop by if you need help.', '{}', t0 - interval '1 hour'),
    (sch, (og ->> 'union')::uuid, null, 'news', 'Late night at Commons is back, open till 1 am', 'mozz sticks, breakfast sandwiches and the good fries. swipes and dining dollars both work.', array[base || 'cheesecake.jpg'], t0 - interval '2 hours'),
    (sch, (og ->> 'pickle')::uuid, null, 'new_org', 'open play every thursday at 5', 'courts at the ''86 field, paddles provided. first open play is thursday at 5. every level, we''re all bad at it.', array[base || 'jump.jpg'], t0 - interval '25 minutes'),
    (sch, (og ->> 'film')::uuid, null, 'new_org', 'darkroom nights + sunday photo walks', 'we share a darkroom in the arts building and do photo walks around troy on sundays. bring any camera, even your phone.', array[base || 'street.jpg'], t0 - interval '2 hours'),
    (sch, (og ->> 'board')::uuid, null, 'new_org', 'catan, codenames and the long ones', '200+ games and a standing table in the library every friday night.', array[base || 'peoples.jpg'], t0 - interval '5 hours'),
    (sch, (og ->> 'offbeat')::uuid, null, 'recap', 'fall showcase was packed', 'third year in a row we ran out of seats. thank you for singing the mr. brightside encore louder than us.', array[base || 'concert.jpg', base || 'peoples.jpg', base || 'costume.jpg'], t0 - interval '1 day'),
    (sch, (og ->> 'outing')::uuid, null, 'recap', 'sunrise hike, no regrets', 'left the union at 5:40 am. worth it. hot cider at the top and nobody fell in the creek this time.', array[base || 'sunset.jpg', base || 'river.jpg', base || 'tree.jpg', base || 'leaves.jpg'], t0 - interval '2 days'),
    (sch, (og ->> 'ko')::uuid, null, 'recap', 'block party recap', '300+ people, two grills, one very tired dj. thanks for keeping it chill with the neighbors.', array[base || 'street.jpg', base || 'jump.jpg'], t0 - interval '3 days');

  -- ---------- tasks, services, deals, pins ----------
  insert into public.tasks (school_id, poster_id, title, details, kind, pay_cents, location_name, from_name, to_name, due_at, est_minutes, created_at) values
    (sch, (u ->> 'sofia')::uuid, 'grab my package from the mail center', 'Small box, fits in a backpack. Drop it at BARH, I''ll be home after 4.', 'pickup', 1200, null, 'Mail Center', 'BARH', d0 + interval '1 day 15 hours', 10, t0 - interval '8 minutes'),
    (sch, (u ->> 'dev')::uuid, 'help me put together a desk', 'i have the allen key and zero patience. 40 min tops, coffee''s on me.', 'service', 2500, '15th St', null, null, d0 + interval '1 day 18 hours', 40, t0 - interval '18 minutes'),
    (sch, (u ->> 'jamiel')::uuid, 'help move a couch up to a 3rd-floor dorm', 'need 2 people, my roommate and i cannot get this thing up the stairs lol. 30 min tops and i''ll throw in pizza', 'service', 4000, 'East Hall', null, null, d0 + interval '1 day 17 hours', 30, t0 - interval '12 minutes'),
    (sch, (u ->> 'ana')::uuid, 'grab my Chipotle order from the Union', 'order''s under ana. stuck in lab, i will love you forever.', 'pickup', 600, null, 'Union', 'Barton', d0 + interval '1 day 13 hours', 15, t0 - interval '9 minutes');
  insert into public.services (school_id, provider_id, title, description, category, price_cents, duration_min, location_name) values
    (sch, (u ->> 'leah')::uuid, 'Grad photos, headshots & club events', 'edited photos back in 3 days.', 'photo', 6000, 60, 'anywhere on campus'),
    (sch, (u ->> 'marcus')::uuid, 'Calc II + physics tutoring', 'got an A in both last year and i explain it like a person, not a textbook. bring your problem sets.', 'tutoring', 2500, 60, 'Folsom Library or zoom'),
    (sch, (u ->> 'priya')::uuid, 'Calc I–III & linear algebra', 'one on one or pairs before exams.', 'tutoring', 2000, 60, 'Folsom Library'),
    (sch, (u ->> 'nadia')::uuid, 'Braids, twists & trims', 'in my dorm or yours.', 'hair', 3000, 90, 'Barton Hall');
  insert into public.deals (school_id, business, title, redeem, location_name, created_by) values
    (sch, 'Collar City Bagels', '15% off', 'show id', '4 min walk', (u ->> 'maya')::uuid),
    (sch, 'Third Street Coffee', '$1 off drinks', 'show rally card', '6 min walk', (u ->> 'maya')::uuid),
    (sch, 'Riverfront Climbing', '$10 day pass', 'student id at desk', '1.2 mi', (u ->> 'maya')::uuid),
    (sch, 'Hudson Noodle Bar', '10% off', 'show id', '9 min walk', (u ->> 'maya')::uuid),
    (sch, 'Monument Thrift', '20% off tues', 'show rally card', '12 min walk', (u ->> 'maya')::uuid),
    (sch, 'Main St. Barbers', '$5 off cuts', 'show id', '8 min walk', (u ->> 'maya')::uuid),
    (sch, 'Ferry St. Coffee', 'free drip refill', 'show rally card', '5 min walk', (u ->> 'maya')::uuid),
    (sch, 'Troy Cinema', '$7 tickets', 'show id', '15 min walk', (u ->> 'maya')::uuid),
    (sch, 'Collar City Cycles', '15% off repairs', 'show id', '10 min walk', (u ->> 'maya')::uuid);
  insert into public.pins (school_id, author_id, kind, body, location_name, lat, lng, expires_at) values
    (sch, (u ->> 'kai')::uuid, 'food', 'leftover pizza from our meeting', 'JEC 3rd floor', 42.7296, -73.6801, t0 + interval '8 hours'),
    (sch, (u ->> 'lena')::uuid, 'hang', 'frisbee on the quad, come through', 'the Quad', 42.7305, -73.6775, t0 + interval '6 hours');
  insert into public.user_locations (user_id, lat, lng, place_name) values
    ((u ->> 'alex')::uuid, 42.7300, -73.6767, 'the Union'), ((u ->> 'priya')::uuid, 42.7312, -73.6790, 'the gym'),
    ((u ->> 'maya')::uuid, 42.7292, -73.6795, 'Sage'), ((u ->> 'jordan')::uuid, 42.7293, -73.6825, 'Folsom'),
    ((u ->> 'sam')::uuid, 42.7308, -73.6812, 'DCC');

  -- ---------- friends and chats ----------
  -- the demo crew are friends with each other and with everyone already here
  insert into public.friendships (requester_id, addressee_id, status, accepted_at)
    select (a.value #>> '{}')::uuid, (b.value #>> '{}')::uuid, 'accepted', t0 from jsonb_each(u) a, jsonb_each(u) b
    where a.key < b.key and a.key in ('maya','jordan','alex','priya','sam','devin') and b.key in ('maya','jordan','alex','priya','sam','devin');
  for r in select id from public.profiles where school_id = sch and school_email not like 'demo.%' and deleted_at is null loop
    insert into public.friendships (requester_id, addressee_id, status, accepted_at)
      select (kv.value #>> '{}')::uuid, r.id, 'accepted', t0 from jsonb_each(u) kv where kv.key in ('maya','jordan','alex','priya','sam','devin') on conflict do nothing;
    -- direct messages
    for p in select * from (values
      ('maya', array['yo are you coming to trivia', 'are you coming thursday?? we need a fourth'], interval '10 minutes'),
      ('jordan', array['food pantry shift saturday morning', 'wanna do this saturday? counts for service hours'], interval '40 minutes'),
      ('alex', array['someone posted a couch job for $40', 'lmk if you claim the couch one lol'], interval '2 hours'),
      ('devin', array['invited you to board game society'], interval '3 hours'),
      ('priya', array['pitch night slides look great'], interval '1 day')
    ) as v(k, lines, ago) loop
      insert into public.threads (school_id, kind, created_by) values (sch, 'dm', (u ->> p.k)::uuid) returning id into th;
      insert into public.thread_members (thread_id, user_id, last_read_at) values (th, (u ->> p.k)::uuid, t0), (th, r.id, t0 - interval '30 days');
      insert into public.messages (thread_id, sender_id, body, created_at)
        select th, (u ->> p.k)::uuid, l, t0 - p.ago - ((array_length(p.lines, 1) - i) * interval '1 minute') from unnest(p.lines) with ordinality as x(l, i);
      update public.threads set last_message_at = t0 - p.ago where id = th;
    end loop;
    -- group chats
    for p in select * from (values
      ('costume crew', array['maya','alex','priya'], 'we should go to this after the party', 'alex', interval '24 minutes'),
      ('saturday crew', array['maya','jordan','alex','priya','sam'], 'brunch at 11 then the game?', 'sam', interval '5 hours'),
      ('spring fest leads', array['maya','dana','theo'], 'union can cover the tents', 'maya', interval '55 minutes')
    ) as v(name, members, last, who, ago) loop
      insert into public.threads (school_id, kind, name, created_by) values (sch, 'group', p.name, (u ->> p.who)::uuid) returning id into th;
      insert into public.thread_members (thread_id, user_id, last_read_at) select th, (u ->> m)::uuid, t0 from unnest(p.members) m;
      insert into public.thread_members (thread_id, user_id, last_read_at) values (th, r.id, t0 - interval '30 days');
      insert into public.messages (thread_id, sender_id, body, created_at) values (th, (u ->> p.who)::uuid, p.last, t0 - p.ago);
      update public.threads set last_message_at = t0 - p.ago where id = th;
    end loop;
    -- a few orgs to be in, like the prototype's profile
    insert into public.org_members (org_id, user_id) select (og ->> k)::uuid, r.id from unnest(array['rocket','outing','esoc']) k on conflict do nothing;
  end loop;
  -- an org channel for each of those three, with everyone in the org in it
  for o in select * from (values ('rocket','launch window is saturday 9 am, weather permitting','theo'), ('outing','gear room is open till 6 today','dana'), ('esoc','pitch night sign-ups close friday','sam')) as v(k, last, who) loop
    insert into public.threads (school_id, kind, name, org_id, created_by) values (sch, 'org_channel', 'general', (og ->> o.k)::uuid, (u ->> o.who)::uuid) returning id into th;
    insert into public.thread_members (thread_id, user_id, last_read_at) select th, user_id, t0 - interval '30 days' from public.org_members where org_id = (og ->> o.k)::uuid;
    insert into public.messages (thread_id, sender_id, body, created_at) values (th, (u ->> o.who)::uuid, o.last, t0 - interval '90 minutes');
  end loop;
  -- seeding shouldn't leave a pile of alerts behind
  delete from public.notifications where created_at >= t0;
end $$;

revoke execute on function public.seed_demo_data(), public.remove_demo_data() from public, anon, authenticated;
select public.seed_demo_data();
