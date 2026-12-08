-- The sample campus, lived in. For rally's own team and the review account: sample people become their friends
-- (so friends-only things like daily drop answers actually show), a few group chats with talk in them, plans they've
-- been asked along to, and the newer corners filled in (the wall, shoutouts, borrow and lend, traditions, an album,
-- a goal, regular spots). Everything belongs to the "demo." accounts at Rally University, so no real school sees it,
-- and it can be run again without doubling anything.
create or replace function public.demo_thrive() returns text
language plpgsql security definer set search_path = public as $$
declare demo uuid; ppl uuid[]; team uuid[]; t uuid; p uuid; th uuid; pl uuid; i int; n int := 0; note text := '';
  gnames text[] := array['thursday dinner crew', 'floor 3', 'gym at 7'];
  talk text[] := array['who''s in for tonight', 'me, after lab', 'save me a seat', 'running 10 late', 'ok grabbing the big table', 'bring the speaker', 'already here', 'same time next week?'];
begin
  select id into demo from schools where hidden and name = 'Rally University';
  if demo is null then return 'no sample campus here'; end if;
  select array_agg(id order by md5(id::text)) into ppl from profiles where school_email like 'demo.%' and deleted_at is null and school_id = demo;
  if ppl is null or cardinality(ppl) < 4 then return 'not enough sample people'; end if;
  select array_agg(distinct u) into team from (
    select user_id as u from admins union select id from profiles where school_email = 'review@rallyu.app') x where u is not null and u <> all (ppl);
  if team is null then return 'nobody to set it up for'; end if;
  perform set_config('rally.bypass', 'on', true);

  -- friends: up to fourteen sample people each
  begin
    foreach t in array team loop
      for i in 1 .. least(14, cardinality(ppl)) loop
        if not exists (select 1 from friendships where (requester_id = ppl[i] and addressee_id = t) or (requester_id = t and addressee_id = ppl[i])) then
          insert into friendships (requester_id, addressee_id, status, accepted_at, created_at) values (ppl[i], t, 'accepted', now() - make_interval(days => i), now() - make_interval(days => i + 1));
          n := n + 1;
        end if;
      end loop;
      update friendships set status = 'accepted', accepted_at = coalesce(accepted_at, now()) where status <> 'accepted' and ((requester_id = t and addressee_id = any (ppl)) or (addressee_id = t and requester_id = any (ppl)));
    end loop;
    note := note || n || ' friendships. ';
  exception when others then note := note || 'friends failed: ' || sqlerrm || '. '; end;

  -- group chats with some talk in them
  begin
    foreach t in array team loop
      for i in 1 .. 3 loop
        if not exists (select 1 from threads x join thread_members m on m.thread_id = x.id where x.kind = 'group' and x.name = gnames[i] and m.user_id = t and x.created_by = any (ppl)) then
          insert into threads (school_id, kind, name, created_by) values (demo, 'group', gnames[i], ppl[i]) returning id into th;
          insert into thread_members (thread_id, user_id) values (th, t) on conflict do nothing;
          for n in 0 .. 3 loop insert into thread_members (thread_id, user_id) values (th, ppl[1 + (i + n) % cardinality(ppl)]) on conflict do nothing; end loop;
          for n in 1 .. 6 loop
            insert into messages (thread_id, sender_id, body, created_at) values (th, ppl[1 + (i + n) % least(4, cardinality(ppl)) + 0], talk[1 + (i * 2 + n) % cardinality(talk)], now() - make_interval(mins => (7 - n) * (11 + i * 9)));
          end loop;
        end if;
      end loop;
    end loop;
    note := note || 'group chats. ';
  exception when others then note := note || 'chats failed: ' || sqlerrm || '. '; end;

  -- plans they've been asked along to (fresh ones each run, old ones cleared)
  begin
    delete from plans where host_id = any (ppl);
    foreach t in array team loop
      for i in 1 .. 3 loop
        insert into plans (school_id, host_id, what, place, at, seats, everyone)
        values (demo, ppl[i], (array['dinner at commons', 'library, then boba', 'pickup soccer'])[i], (array['commons', 'folsom, meet by the front desk', 'the ''86 field'])[i],
                (array[now() + interval '100 minutes', date_trunc('day', now()) + interval '1 day 19 hours', date_trunc('day', now()) + interval '3 days 15 hours'])[i], (array[null, 5, null])[i]::int, false) returning id into pl;
        insert into plan_people (plan_id, user_id, status) values (pl, ppl[i], 'in'), (pl, t, 'asked') on conflict do nothing;
        insert into plan_people (plan_id, user_id, status) values (pl, ppl[1 + (i + 3) % cardinality(ppl)], 'in'), (pl, ppl[1 + (i + 5) % cardinality(ppl)], case when i = 2 then 'asked' else 'in' end) on conflict do nothing;
      end loop;
    end loop;
    note := note || 'plans. ';
  exception when others then note := note || 'plans failed: ' || sqlerrm || '. '; end;

  -- the wall: a mark from every sample person
  begin
    for i in 1 .. cardinality(ppl) loop
      insert into drawings (week_id, school_id, user_id, kind, sticker, color, status, created_at)
      select null, demo, ppl[i], 'sticker', (array['star', 'heart', 'smile', 'thumb', 'fist', 'cap', 'globe', 'camera', 'megaphone', 'compass', 'home', 'handshake'])[1 + i % 12],
             (array['#C9E2E8', '#DCE5D2', '#FFF0C4', '#ffd5d8', '#F3B9A6', '#EBD7C3'])[1 + i % 6], 'approved', now() - make_interval(days => cardinality(ppl) - i)
       where not exists (select 1 from drawings where user_id = ppl[i] and week_id is null);
    end loop;
    note := note || 'wall. ';
  exception when others then note := note || 'wall failed: ' || sqlerrm || '. '; end;

  -- shoutouts, borrow and lend, traditions, an album, a goal, regular spots
  begin
    if not exists (select 1 from shoutouts where school_id = demo) then
      insert into shoutouts (school_id, from_id, to_name, to_where, body, created_at) values
        (demo, ppl[1], 'Linda', 'commons dining hall', 'remembers my order every morning and always asks how exams went', now() - interval '3 hours'),
        (demo, ppl[2], 'Sam the TA', 'data structures', 'stayed an hour past office hours until my heap finally worked', now() - interval '1 day'),
        (demo, ppl[3], 'whoever returned my wallet', 'the union front desk', 'everything was still in it. you''re the best of us', now() - interval '2 days'),
        (demo, ppl[4], 'Marcus', 'floor 3', 'carried my whole fridge up three flights and wouldn''t take anything for it', now() - interval '4 days');
      insert into shoutout_hearts (shoutout_id, user_id) select s.id, x from shoutouts s, unnest(ppl[1:9]) x where s.school_id = demo and abs(hashtext(s.id::text || x::text)) % 3 <> 0 on conflict do nothing;
    end if;
    if not exists (select 1 from borrows where school_id = demo) then
      insert into borrows (school_id, user_id, kind, what, note, created_at) values
        (demo, ppl[2], 'need', 'a ladder', 'just for an hour on saturday', now() - interval '2 hours'),
        (demo, ppl[5 % cardinality(ppl) + 1], 'have', 'a drill and bits', 'pick it up from my floor any evening', now() - interval '1 day'),
        (demo, ppl[3], 'need', 'a graphing calculator', 'for thursday''s exam, back the same day', now() - interval '5 hours'),
        (demo, ppl[4], 'have', 'a hand truck', null, now() - interval '3 days');
    end if;
    if not exists (select 1 from traditions where school_id = demo) then
      insert into traditions (school_id, title, body, when_text, position) values
        (demo, 'the first snow sled', 'the first real snow, everyone takes a dining hall tray to the hill behind the library. nobody knows who started it.', 'the first snow', 0),
        (demo, 'midnight breakfast', 'the night before finals start, the dining hall opens at midnight and professors serve the pancakes.', 'finals week', 1),
        (demo, 'the big red game', 'the one hockey game where the whole school wears red and brings something loud.', 'february', 2);
      insert into tradition_done (tradition_id, user_id) select tr.id, x from traditions tr, unnest(ppl) x where tr.school_id = demo and abs(hashtext(tr.id::text || x::text)) % 2 = 0 on conflict do nothing;
    end if;
    if not exists (select 1 from moments where school_id = demo) then
      insert into moments (school_id, title, blurb, created_by) values (demo, 'first snow', 'show us the quad', ppl[1]);
    end if;
    if not exists (select 1 from campus_goals where school_id = demo) then
      insert into campus_goals (school_id, title, blurb, kind, target, manual_count, created_by) values (demo, '1,000 cans for the food drive', 'drop them at the union front desk', 'manual', 1000, 412, ppl[1]);
    end if;
    for i in 1 .. least(9, cardinality(ppl)) loop
      insert into regular_spots (user_id, school_id, place, key) values (ppl[i], demo, (array['jacob''s cafe', 'folsom 3rd floor', 'the mueller center'])[1 + i % 3], (array['jacobs cafe', 'folsom 3rd floor', 'mueller center'])[1 + i % 3]) on conflict do nothing;
    end loop;
    note := note || 'campus life. ';
  exception when others then note := note || 'campus life failed: ' || sqlerrm || '. '; end;
  return note;
end $$;
revoke execute on function public.demo_thrive() from anon, public, authenticated;

/** For rally's team: fill the sample campus in again (plans are remade with fresh times). */
create or replace function public.demo_thrive_again() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only rally''s team can do that'; end if;
  return public.demo_thrive();
end $$;
revoke execute on function public.demo_thrive_again() from anon, public;
grant execute on function public.demo_thrive_again() to authenticated;

-- plans go stale by the hour, so the sample ones are remade every morning
do $$ begin
  raise notice 'demo_thrive: %', public.demo_thrive();
  begin perform cron.schedule('rally-demo-thrive', '10 11 * * *', 'select public.demo_thrive()'); exception when others then null; end;
end $$;
