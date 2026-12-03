-- Sample comments, so the comments panel and the line of conversation under a card have something to show.
-- Written by sample students on sample events and posts; removed with the rest of the sample data.
do $$
declare ev record; who uuid[]; n int := 0; lines text[]; k int; c uuid;
  general text[] := array['who else is going', 'i''ll be there', 'bringing my roommate', 'is this beginner friendly?', 'last one was so fun', 'can i show up late?', 'counting down', 'see you all there', 'do i need to bring anything', 'this is the one'];
begin
  select array_agg(id order by school_email) into who from public.profiles where school_email like 'demo.%';
  if who is null or array_length(who, 1) < 4 then return; end if;
  for ev in select e.id, e.title from public.events e where e.cover_path like 'https://rallyu.app/demo/%' and e.starts_at > now() order by e.starts_at limit 24 loop
    n := n + 1;
    if n % 3 = 0 then continue; end if;   -- some cards stay quiet
    lines := case
      when ev.title ilike '%pancake%' then array['chocolate chip or i riot', 'do they have gluten free?', 'best night of the semester']
      when ev.title ilike '%chess%' or ev.title ilike '%blitz%' then array['is there a rating cap?', 'bringing my own clock', 'first timer, be nice']
      when ev.title ilike '%ski%' or ev.title ilike '%snow%' then array['is there a bus from the union?', 'can i rent gear there', 'never skied before, still ok?']
      when ev.title ilike '%hike%' then array['how long is the trail', 'carpooling from the union?', 'bringing hot chocolate']
      when ev.title ilike '%game%' or ev.title ilike '%codenames%' then array['can i join solo', 'what engine are people using', 'snacks??']
      when ev.title ilike '%trivia%' then array['need one more for our team', 'we''re defending our title', 'what''s the theme this week']
      else array[general[1 + (n % 10)], general[1 + ((n + 3) % 10)], general[1 + ((n + 6) % 10)]] end;
    for k in 1 .. (2 + n % 2) loop
      insert into public.comments (target_type, target_id, author_id, body, created_at)
      values ('event', ev.id, who[1 + ((n * 3 + k) % array_length(who, 1))], lines[1 + ((k - 1) % array_length(lines, 1))], now() - ((n * 7 + k * 19) || ' minutes')::interval)
      returning id into c;
      if k = 1 then insert into public.comment_likes (comment_id, user_id) values (c, who[1 + ((n + 5) % array_length(who, 1))]) on conflict do nothing; end if;
    end loop;
  end loop;
  n := 0;
  for ev in select p.id, p.title from public.posts p where p.deleted_at is null and p.kind in ('recap', 'news', 'text')
              and (p.author_id = any (who) or p.org_id in (select id from public.orgs where slug like 'demo-%')) order by p.created_at desc limit 10 loop
    n := n + 1;
    if n % 2 = 0 then continue; end if;
    for k in 1 .. 2 loop
      insert into public.comments (target_type, target_id, author_id, body, created_at)
      values ('post', ev.id, who[1 + ((n * 5 + k) % array_length(who, 1))], (array['this was so good', 'when''s the next one', 'the photos came out great', 'so glad i went'])[1 + ((n + k) % 4)], now() - ((n * 31 + k * 11) || ' minutes')::interval);
    end loop;
  end loop;
end $$;
