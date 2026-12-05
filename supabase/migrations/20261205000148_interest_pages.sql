-- Interest pages: each interest (climbing, lifting, startups...) has a page with the people into it at your school
-- and a board anyone there can post to ("anyone want to lift mornings?"). Board posts are ordinary posts with an
-- interest on them, so replies, reports and moderation work as they do for every post.
alter table public.posts add column if not exists interest text check (interest is null or char_length(interest) <= 40);
create index if not exists posts_interest_idx on public.posts (school_id, interest, created_at desc) where interest is not null;

-- who's into it here: a count, friends with faces, and a few others (only people who show their interests)
create or replace function public.interest_page(name text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); sch uuid := public.my_school(); k text := lower(trim(name));
begin
  if me is null then raise exception 'sign in first'; end if;
  return jsonb_build_object(
    'people', (select count(*) from profiles p where p.school_id = sch and p.deleted_at is null and k = any (p.interests)),
    'mine', exists (select 1 from profiles where id = me and k = any (interests)),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name, 'avatar_path', x.avatar_path)) from (
        select pc.id, pc.full_name, pc.avatar_path from profile_cards pc join profiles p on p.id = pc.id
         where p.school_id = sch and p.deleted_at is null and p.id <> me and k = any (p.interests) and public.are_friends(me, p.id)
         limit 12) x), '[]'::jsonb),
    'others', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'full_name', x.full_name, 'avatar_path', x.avatar_path, 'class_year', x.class_year)) from (
        select pc.id, pc.full_name, pc.avatar_path, pc.class_year from profile_cards pc join profiles p on p.id = pc.id
         where p.school_id = sch and p.deleted_at is null and p.id <> me and k = any (pc.interests) and not public.are_friends(me, p.id)
         order by (p.class_year = (select class_year from profiles where id = me)) desc nulls last, p.created_at desc
         limit 12) x), '[]'::jsonb));
end $$;
revoke all on function public.interest_page(text) from public, anon;
grant execute on function public.interest_page(text) to authenticated;

-- how many people picked each interest here, for the busiest-first order on lists
create or replace function public.interest_counts() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(i, n), '{}'::jsonb) from (
    select i, count(*) n from profiles p, unnest(p.interests) i
     where p.school_id = public.my_school() and p.deleted_at is null group by i) x
$$;
revoke all on function public.interest_counts() from public, anon;
grant execute on function public.interest_counts() to authenticated;

-- ---------- samples on the sample campus ----------
do $$
declare demo uuid; ppl uuid[]; n int; pid uuid; i int := 0; r record;
  ints text[] := array['lifting','climbing','running','startups','gaming','board games','coffee','music','hiking','coding','film','cooking','soccer','photography'];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  perform set_config('rally.bypass', 'on', true);
  select array_agg(id order by created_at) into ppl from public.profiles where school_id = demo and deleted_at is null and role = 'student';
  n := coalesce(array_length(ppl, 1), 0);
  if n < 4 then return; end if;
  -- everyone on the sample campus gets two to four interests
  update public.profiles p set interests = (select array_agg(x) from (select ints[1 + ((abs(hashtext(p.id::text || g::text))) % array_length(ints, 1))] x from generate_series(1, 2 + abs(hashtext(p.id::text)) % 3) g) y)
   where p.school_id = demo and p.deleted_at is null and coalesce(array_length(p.interests, 1), 0) = 0;
  if exists (select 1 from public.posts where school_id = demo and interest is not null) then return; end if;
  for r in select * from (values
    ('lifting', 'anyone want to lift mornings?', 'trying to get to the gym at 7 before class mon/wed/fri. looking for someone to keep me honest. i''m mostly doing push pull legs.', array['i''m down for mon/wed, fri is rough for me', 'same, 7am works. armory or the field house?']),
    ('lifting', 'when is the gym least crowded?', 'went at 5pm yesterday and waited 20 min for a rack. is it better at night?', array['after 9 it''s basically empty', 'early morning is the move']),
    ('climbing', 'new to bouldering, any tips?', 'just got shoes. what grades should i start on and is there a beginner night?', array['start on v0-v1 and focus on footwork', 'the climbing club does a beginner night on thursdays']),
    ('running', 'sunday long run group', 'doing an easy 6 miles along the river sunday at 9. any pace welcome, we wait at the turnaround.', array['i''m in!', 'what''s the meeting spot?']),
    ('startups', 'looking for a technical cofounder', 'working on an app for splitting textbooks between classes. have 40 people on the waitlist. dm me if you code and want in.', array['what stack are you thinking?']),
    ('gaming', 'smash tournament next friday?', 'thinking of running a small bracket in the union. would people come if we did 6pm?', array['i''ll bring my switch', 'yes please']),
    ('board games', 'catan night this week', 'have catan and ticket to ride. anyone want to play thursday night in the library group room?', array['count me in for catan']),
    ('coffee', 'best spot to study with coffee?', 'the union cafe closes too early. where do people go after 8?', array['the place on 3rd st is open til 11']),
    ('music', 'need a drummer', 'we have guitar, bass and vocals. playing mostly indie and some covers. jam this weekend?', array['i play a little, how serious is it?']),
    ('hiking', 'anyone going to the adirondacks?', 'looking to carpool for a day hike saturday. have room for 3.', array['which trail?', 'i can split gas'])
  ) as t(k, title, body, replies) loop
    i := i + 1;
    insert into public.posts (school_id, author_id, kind, title, body, interest, created_at)
      values (demo, ppl[1 + (i * 3) % n], 'text', r.title, r.body, r.k, now() - make_interval(hours => i * 7))
      returning id into pid;
    for j in 1 .. coalesce(array_length(r.replies, 1), 0) loop
      insert into public.comments (target_type, target_id, author_id, body, created_at)
        values ('post', pid, ppl[1 + (i * 3 + j * 5) % n], r.replies[j], now() - make_interval(hours => i * 7) + make_interval(mins => j * 40));
    end loop;
  end loop;
end $$;
