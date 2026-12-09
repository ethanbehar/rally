-- 1. Hosts hear about "going" the way authors hear about upvotes: at 10, 25, 50, 100, 250, 500, 1000 and every
--    thousand after, one line per event that counts up (an unread one is replaced), to the host and the org's officers.
-- 2. A sample event that blew up, on the hidden sample campus: the Touch Grass Festival, hosted by Touch Grass
--    Collective with Ethan as president, so the host side of a huge event (numbers, shares, notifications) can be
--    seen. 600 extra sample people (not set up, so they don't show in people lists) make up the crowd.

create table if not exists public.event_going_notes (
  event_id uuid primary key references public.events (id) on delete cascade,
  n        int not null
);
alter table public.event_going_notes enable row level security;

create or replace function public.going_milestone() returns trigger
language plpgsql security definer set search_path = public as $$
declare e public.events; n int; said int; u uuid;
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' or new.status <> 'going' then return null; end if;
  if tg_op = 'UPDATE' and old.status = 'going' then return null; end if;
  select * into e from events where id = new.event_id;
  if e.id is null then return null; end if;
  select count(*) into n from event_rsvps where event_id = e.id and status = 'going';
  if not (n in (10, 25, 50, 100, 250, 500) or (n >= 1000 and n % 1000 = 0)) then return null; end if;
  select g.n into said from event_going_notes g where g.event_id = e.id;
  if said is not null and said >= n then return null; end if;
  insert into event_going_notes (event_id, n) values (e.id, n) on conflict (event_id) do update set n = excluded.n;
  for u in select distinct x from (
      select coalesce(e.host_user_id, e.created_by) x
      union select m.user_id from org_members m where e.org_id is not null and m.org_id = e.org_id and m.status = 'active' and m.role in ('owner', 'officer')) y
     where x is not null loop
    delete from notifications where user_id = u and kind = 'events' and link = '/event/' || e.id and title like '% going' and read_at is null;
    perform public.notify(u, 'events', e.title || ': ' || n || ' going', '/event/' || e.id, 'and counting');
  end loop;
  return null;
end $$;
drop trigger if exists event_rsvps_milestone on public.event_rsvps;
create trigger event_rsvps_milestone after insert or update of status on public.event_rsvps for each row execute function public.going_milestone();

-- Comments on your event or post: one line that counts up ("Maya and 12 others commented on X"), not one
-- notification per comment. A new line starts once you've read the last one. Replies to you stay one each (they're
-- to you). Sample data doesn't notify.
create table if not exists public.comment_note_since (
  user_id uuid not null references public.profiles (id) on delete cascade,
  link    text not null,
  since   timestamptz not null,
  primary key (user_id, link)
);
alter table public.comment_note_since enable row level security;

create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; what text; who text; parent_author uuid; l text; open_id uuid; since_ timestamptz; others int;
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' then return new; end if;
  select split_part(full_name, ' ', 1) into who from public.profiles where id = new.author_id;
  if new.target_type = 'event' then select coalesce(host_user_id, created_by), title into owner, what from public.events where id = new.target_id;
  elsif new.target_type = 'post' then select author_id, coalesce(nullif(title, ''), 'your post') into owner, what from public.posts where id = new.target_id;
  else return new; end if;
  l := '/' || new.target_type || '/' || new.target_id;
  if owner is not null and owner <> new.author_id then
    select id into open_id from notifications where user_id = owner and kind = 'comment' and link = l and read_at is null and title not like '% replied to you' order by created_at desc limit 1;
    if open_id is null then
      insert into comment_note_since (user_id, link, since) values (owner, l, new.created_at) on conflict (user_id, link) do update set since = excluded.since;
      perform public.notify(owner, 'comment', who || ' commented on ' || what, l, new.body);
    else
      select since into since_ from comment_note_since where user_id = owner and link = l;
      select count(distinct author_id) - 1 into others from comments
       where target_type = new.target_type and target_id = new.target_id and deleted_at is null and author_id <> owner and created_at >= coalesce(since_, now() - interval '1 day');
      update notifications set title = left(who || case when others > 0 then ' and ' || others || case when others = 1 then ' other' else ' others' end else '' end || ' commented on ' || what, 140),
                               body = left(new.body, 200), created_at = now()
       where id = open_id;
    end if;
  end if;
  if new.parent_id is not null then
    select author_id into parent_author from public.comments where id = new.parent_id;
    if parent_author is distinct from owner then
      perform public.notify(parent_author, 'comment', who || ' replied to you', l, new.body);
    end if;
  end if;
  return new;
end $$;

do $$
declare
  demo uuid; me uuid; ppl uuid[]; n int; crowd uuid[]; org uuid; ev uuid; post uuid; post2 uuid; c uuid; i int; u uuid;
  base text := 'https://rallyu.app/demo/';
  firsts text[] := array['Ava','Liam','Mia','Noah','Zoe','Eli','Ivy','Owen','Lena','Max','Nora','Sam','Ruby','Jack','Tess','Leo','Maya','Finn','Iris','Cal','Jade','Theo','Rosa','Kai','Lucy','Ben','June','Ash','Cleo','Gus'];
  lasts text[] := array['Kim','Patel','Garcia','Nguyen','Brooks','Shah','Lopez','Reed','Chen','Cole','Diaz','Ward','Hill','Moss','Park','Fox','Lane','Wu','Ross','Gray'];
  says text[] := array[
    'this is going to be the best day of the semester',
    'who''s bringing a speaker',
    'is there a rain date??',
    'the food truck lineup is insane',
    'i''ve never seen this many people going to anything',
    'bringing my whole floor',
    'can we bring blankets',
    'finally an excuse to go outside',
    'what time does the silent disco start',
    'is it free?? asking for 12 friends',
    'the hammock zone better be real',
    'i will be there at 11:59',
    'touch grass? in this economy?',
    'someone please make a carpool from the east lot',
    'last year''s was so good i''m not missing this one',
    'will there be lawn games',
    'i''m volunteering, come say hi at the welcome tent',
    'please tell me there''s a sunset set',
    'this is the most rpi thing ever and i love it',
    'is the frisbee tournament open to anyone',
    'dog friendly??',
    'my mom asked if she can come',
    'already planning my outfit',
    'the poster alone got me',
    'grass has never been touched this hard'];
  replies text[] := array['yes!', 'same', 'right??', 'it''s free, that''s the best part', 'rain date is the next saturday', 'see you there', 'lawn games confirmed', 'dogs on a leash are welcome'];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  perform set_config('rally.bypass', 'on', true);
  select id into me from public.profiles where lower(school_email) = 'behare2@rpi.edu';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%' and school_email not like 'demo.crowd%' and school_id = demo and deleted_at is null;
  n := coalesce(cardinality(ppl), 0);
  if n < 16 then return; end if;
  if exists (select 1 from public.orgs where school_id = demo and slug = 'demo-touchgrass') then return; end if;

  -- the crowd
  for i in 1 .. 600 loop
    u := ('00000000-0000-4000-9000-' || lpad(i::text, 12, '0'))::uuid;
    if not exists (select 1 from auth.users where id = u) then
      insert into auth.users (id, email) values (u, 'demo.crowd' || i || '@rpi.edu');
    end if;
    update public.profiles set school_id = demo, full_name = firsts[1 + (i * 7) % 30] || ' ' || lasts[1 + (i * 3) % 20],
      class_year = 2026 + i % 4, onboarded = false where id = u;
  end loop;
  select array_agg(id order by school_email) into crowd from public.profiles where school_email like 'demo.crowd%' and school_id = demo;

  -- the host, with Ethan as president
  insert into public.orgs (school_id, name, slug, initials, category, kind, color, tagline, about, status, created_by, created_at, logo_path)
  values (demo, 'Touch Grass Collective', 'demo-touchgrass', 'TG', 'social', 'club', '#B9D6A9', 'getting everyone outside',
          'we run the touch grass festival every spring and fall, plus picnics, stargazing and the occasional hammock meetup.', 'active', coalesce(me, ppl[1]), now() - interval '300 days', base || 'logos/outing.svg')
  returning id into org;
  if me is not null then insert into public.org_members (org_id, user_id, role, title, status, joined_at) values (org, me, 'owner', 'President', 'active', now() - interval '300 days') on conflict do nothing; end if;
  insert into public.org_members (org_id, user_id, role, title, status, joined_at)
  select org, ppl[k], case when k <= 4 then 'officer' else 'member' end::member_role,
         (array['Vice President', 'Treasurer', 'Events Chair', 'Social Chair'])[k], 'active', now() - make_interval(days => 20 + k * 9)
    from generate_series(1, least(n, 14)) k on conflict do nothing;
  -- a wave of new members this week
  insert into public.org_members (org_id, user_id, role, status, joined_at)
  select org, crowd[k], 'member', 'active', now() - make_interval(hours => k * 3) from generate_series(1, 140) k on conflict do nothing;

  -- the event: next saturday afternoon on the field
  insert into public.events (school_id, org_id, host_user_id, title, description, starts_at, ends_at, location_name, cover_path, created_by, created_at, comments_on,
                             highlights, what_to_bring)
  values (demo, org, me, 'Touch Grass Festival',
          'the biggest day outside all year. bring a blanket and your friends.',
          date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' + make_interval(days => 13 - extract(dow from now() at time zone 'America/New_York')::int, hours => 12),
          date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' + make_interval(days => 13 - extract(dow from now() at time zone 'America/New_York')::int, hours => 20),
          'the ''86 field', base || 'concert.jpg', coalesce(me, ppl[1]), now() - interval '4 days', true,
          array['live music, noon to sunset', '8 food trucks', 'silent disco at sunset', 'frisbee tournament', 'hammock zone'], 'a blanket, sunscreen, a water bottle')
  returning id into ev;

  -- going and saved: most of it in the last two days, so it's trending now
  insert into public.event_rsvps (event_id, user_id, status, created_at)
  select ev, x, 'going', now() - make_interval(mins => (abs(hashtext(x::text)) % 2880)) from unnest(ppl[1:n] || crowd[1:520]) x on conflict do nothing;
  insert into public.event_rsvps (event_id, user_id, status, created_at)
  select ev, x, 'saved', now() - make_interval(mins => (abs(hashtext(x::text || 's')) % 4000)) from unnest(crowd[521:600]) x on conflict do nothing;

  -- talk: a lot of it, with replies
  for i in 1 .. 75 loop
    insert into public.comments (target_type, target_id, author_id, body, created_at)
    values ('event', ev, ppl[1 + (i * 5) % n], says[1 + (i - 1) % cardinality(says)], now() - make_interval(mins => i * 37))
    returning id into c;
    if i % 3 = 0 then
      insert into public.comments (target_type, target_id, author_id, parent_id, body, created_at)
      values ('event', ev, ppl[1 + (i * 11) % n], c, replies[1 + (i / 3) % cardinality(replies)], now() - make_interval(mins => i * 37 - 9));
    end if;
  end loop;

  -- shares: the link opened 1,400 times, by sample people's shares, some of whom then said they're going
  insert into public.share_opens (event_id, kind, sharer_id, viewer_id, visitor, at)
  select ev, 'event', ppl[1 + (k * 7) % n], case when k % 3 = 0 then crowd[1 + k % 520] end, 'v' || k, now() - make_interval(mins => (k * 13) % 5000)
    from generate_series(1, 1400) k;

  -- the announcement post, with a ton of upvotes, reactions and comments
  insert into public.posts (school_id, author_id, org_id, kind, title, body, image_paths, event_id, created_at)
  values (demo, coalesce(me, ppl[1]), org, 'text', 'touch grass festival lineup is out',
          'eight food trucks, three bands, a silent disco at sunset and the frisbee tournament is back. 500+ of you are going. see you on the lawn.',
          array[base || 'jump.jpg', base || 'peoples.jpg'], ev, now() - interval '30 hours')
  returning id into post;
  insert into public.post_votes (post_id, user_id, created_at)
  select post, x, now() - make_interval(mins => (abs(hashtext(x::text || 'v')) % 1800)) from unnest(ppl[1:n] || crowd[1:430]) x on conflict do nothing;
  insert into public.post_reactions (post_id, user_id, emoji, created_at)
  select post, crowd[k], (array['🔥', '🌱', '☀️', '🙌'])[1 + k % 4], now() - make_interval(mins => k * 4) from generate_series(1, 260) k on conflict do nothing;
  for i in 1 .. 48 loop
    insert into public.comments (target_type, target_id, author_id, body, created_at)
    values ('post', post, ppl[1 + (i * 3) % n], says[1 + (i * 2) % cardinality(says)], now() - make_interval(mins => i * 29));
  end loop;
  post2 := post;

  -- what Ethan sees in his notifications
  if me is not null then
    insert into public.notifications (user_id, kind, title, body, link, created_at, sample) values
      (me, 'events', 'Touch Grass Festival: 500 going', 'and counting', '/event/' || ev, now() - interval '40 minutes', true),
      (me, 'posts', 'your post has 250 upvotes', 'touch grass festival lineup is out', '/post/' || post2, now() - interval '2 hours', true),
      (me, 'events', 'Touch Grass Festival is trending', 'the most saved and shared thing on campus today', '/event/' || ev, now() - interval '5 hours', true),
      (me, 'comment', 'Jordan and 41 others commented on Touch Grass Festival', 'is there a rain date??', '/event/' || ev, now() - interval '7 hours', true),
      (me, 'orgs', '140 people joined Touch Grass Collective this week', 'most from the festival', '/org/' || org, now() - interval '20 hours', true);
    insert into public.event_going_notes (event_id, n) values (ev, 500) on conflict do nothing;
    insert into public.post_upvote_notes (post_id, n) values (post2, 250) on conflict do nothing;
  end if;
end $$;
