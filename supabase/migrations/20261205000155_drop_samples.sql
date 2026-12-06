-- Sample answers to the daily drop on the sample campus (Rally University), so the drop never looks empty there.
-- Each day, the first time someone on that campus opens it, a handful of sample people (their friends first) answer
-- the day's question: a choice for a pick, a number for a scale, and for a written one an answer from a small bank.
-- Real campuses are never touched.

create table if not exists public.drop_sample_answers (
  prompt text not null,        -- the question it answers, or '' for answers that fit almost any question
  body   text not null check (char_length(body) between 1 and 200)
);
alter table public.drop_sample_answers enable row level security;   -- nobody reads it directly

insert into public.drop_sample_answers (prompt, body)
select v.p, v.b from (values
  ('best thing you ate on campus this week', 'the spicy chicken wrap at the union, no contest'),
  ('best thing you ate on campus this week', 'commons brunch waffles with the good syrup'),
  ('best thing you ate on campus this week', 'free pizza at the robotics meeting tbh'),
  ('best thing you ate on campus this week', 'pho from the food truck by the library'),
  ('best thing you ate on campus this week', 'a bagel at 1am from the late night window'),
  ('best thing you ate on campus this week', 'mac and cheese bar thursday. elite'),
  ('where are you studying tonight', 'folsom 3rd floor quiet room'),
  ('where are you studying tonight', 'my bed, realistically'),
  ('where are you studying tonight', 'union study rooms if one is open'),
  ('where are you studying tonight', 'the 24 hour lounge in barton'),
  ('where are you studying tonight', 'cafe with the big windows on 2nd st'),
  ('where are you studying tonight', 'wherever my group chat says'),
  ('one event everyone should go to', 'the late night skate on friday'),
  ('one event everyone should go to', 'open mic at the rathskeller'),
  ('one event everyone should go to', 'chess club blitz night, you will lose and love it'),
  ('one event everyone should go to', 'the hackathon kickoff, free food all weekend'),
  ('one event everyone should go to', 'any a cappella concert honestly'),
  ('your comfort show right now', 'new girl for the fourth time'),
  ('your comfort show right now', 'great british bake off'),
  ('your comfort show right now', 'avatar the last airbender'),
  ('your comfort show right now', 'parks and rec, always'),
  ('your comfort show right now', 'gilmore girls because it''s cold out'),
  ('best spot on campus nobody knows about', 'sunrise on the quad roof, no regrets'),
  ('best spot on campus nobody knows about', 'the bench behind the chapel'),
  ('best spot on campus nobody knows about', 'top floor of the engineering building at night'),
  ('best spot on campus nobody knows about', 'the music practice rooms, there''s a piano'),
  ('best spot on campus nobody knows about', 'the greenhouse on the science center roof'),
  ('what are you avoiding doing', 'my lab report. it''s due tomorrow'),
  ('what are you avoiding doing', 'laundry, for week two'),
  ('what are you avoiding doing', 'replying to my mom'),
  ('what are you avoiding doing', 'signing up for spring classes'),
  ('what are you avoiding doing', 'the gym'),
  ('song on repeat', 'espresso, still'),
  ('song on repeat', 'something by boygenius'),
  ('song on repeat', 'the entire sza album'),
  ('song on repeat', 'mr brightside, it''s a lifestyle'),
  ('song on repeat', 'whatever the dining hall was playing at lunch'),
  ('hot take about the dining hall', 'the salad bar is the best part and i''ll die on it'),
  ('hot take about the dining hall', 'taco tuesday is overrated'),
  ('hot take about the dining hall', 'they should keep brunch till 3'),
  ('hot take about the dining hall', 'the soup is lowkey amazing'),
  ('hot take about the dining hall', 'cereal counts as dinner'),
  ('what would you teach a class on', 'how to cook for 4 dollars a day'),
  ('what would you teach a class on', 'film photography'),
  ('what would you teach a class on', 'speedrunning homework'),
  ('what would you teach a class on', 'how to actually use a planner'),
  ('what would you teach a class on', 'rock climbing for scared people'),
  ('the last thing that made you laugh', 'my roommate fell asleep mid sentence'),
  ('the last thing that made you laugh', 'the goose chasing a tour group'),
  ('the last thing that made you laugh', 'my professor''s cat joining zoom'),
  ('the last thing that made you laugh', 'a typo in the club group chat'),
  ('the last thing that made you laugh', 'someone''s fire alarm cooking'),
  ('who should we be following', 'the campus goose account'),
  ('who should we be following', 'climbing club, their posts are so good'),
  ('who should we be following', 'the late night food truck'),
  ('who should we be following', 'whoever runs the library instagram'),
  ('what''s your friday plan', 'trivia at the rathskeller then sleep'),
  ('what''s your friday plan', 'movie night in the lounge'),
  ('what''s your friday plan', 'home for the weekend'),
  ('what''s your friday plan', 'climbing then wings'),
  ('what''s your friday plan', 'the hockey game!!'),
  ('one thing you''d change about campus', 'more outlets in the library'),
  ('one thing you''d change about campus', 'a shuttle that runs after midnight'),
  ('one thing you''d change about campus', 'heated paths in winter please'),
  ('one thing you''d change about campus', 'a real coffee place in the union'),
  ('one thing you''d change about campus', 'more benches on the quad'),
  ('what are you proud of this week', 'finished my first 5k'),
  ('what are you proud of this week', 'got an a on the orgo exam'),
  ('what are you proud of this week', 'went to a club meeting alone'),
  ('what are you proud of this week', 'cooked a real dinner'),
  ('what are you proud of this week', 'made it to every 8am'),
  ('what''s the move tonight', 'trivia at the rathskeller'),
  ('what''s the move tonight', 'movie in the lounge, bring snacks'),
  ('what''s the move tonight', 'early night honestly'),
  ('what''s the move tonight', 'pickup soccer then food'),
  ('', 'honestly still thinking about it'),
  ('', 'ask me again after my midterm'),
  ('', 'the union, always the union'),
  ('', 'whatever my roommate says'),
  ('', 'something with free food'),
  ('', 'this one is hard. pass for now')
) v(p, b)
where not exists (select 1 from public.drop_sample_answers);

create or replace function public.drop_fill_samples(d date) returns void
language plpgsql security definer set search_path = public as $$
declare demo uuid; dd drop_days; r record; k int := 0; pick text; nbank int;
begin
  select id into demo from schools where hidden and name = 'Rally University';
  if demo is null or public.my_school() is distinct from demo then return; end if;
  if d <> (now() at time zone 'America/New_York')::date then return; end if;
  select * into dd from drop_days where day = d;
  if dd.day is null then return; end if;
  -- already done today
  if (select count(*) from drop_answers a join profiles p on p.id = a.user_id where a.day = d and p.school_email like 'demo.%') >= 4 then return; end if;
  select count(*) into nbank from drop_sample_answers where prompt = dd.body;
  -- the caller's sample friends first, then anyone else on the sample campus
  for r in
    select p.id, row_number() over () as rn from (
      select p.id,
             exists (select 1 from friendships f where f.status = 'accepted'
                      and ((f.requester_id = auth.uid() and f.addressee_id = p.id) or (f.addressee_id = auth.uid() and f.requester_id = p.id))) as fr
        from profiles p
       where p.school_id = demo and p.school_email like 'demo.%' and p.deleted_at is null
         and not exists (select 1 from drop_answers a where a.day = d and a.user_id = p.id)
       order by 2 desc, md5(p.id::text || d::text)
       limit 6) p
  loop
    k := k + 1;
    if dd.kind = 'pick' and dd.options is not null then
      pick := dd.options[1 + (abs(hashtext(r.id::text || d::text)) % array_length(dd.options, 1))];
    elsif dd.kind = 'scale' then
      pick := (3 + abs(hashtext(r.id::text || d::text)) % 7)::text;
    else
      select b.body into pick from drop_sample_answers b
       where b.prompt = case when nbank >= 3 then dd.body else '' end
       order by md5(b.body || d::text) offset (k - 1) % greatest(1, case when nbank >= 3 then nbank else 6 end) limit 1;
    end if;
    if pick is null then continue; end if;
    -- spread through the day so far, never before 7am
    insert into drop_answers (day, user_id, body, created_at)
    values (d, r.id, pick, greatest(date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' + interval '7 hours',
                                     now() - make_interval(mins => 9 + k * 37)))
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.drop_fill_samples(date) from public, anon, authenticated;

-- today's question, as before, with the sample campus's answers filled in first
create or replace function public.drop_today(d date default (now() at time zone 'America/New_York')::date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare body_ text; dd drop_days; mine text; tally jsonb;
begin
  body_ := public.drop_prompt(d);
  begin perform public.drop_fill_samples(d); exception when others then null; end;
  select * into dd from drop_days where day = d;
  select a.body into mine from drop_answers a where a.day = d and a.user_id = auth.uid();
  if mine is not null and dd.kind in ('pick', 'scale') then
    select coalesce(jsonb_object_agg(x.body, x.n), '{}'::jsonb) into tally from (
      select a.body, count(*)::int as n from drop_answers a join profiles p on p.id = a.user_id
       where a.day = d and p.school_id = public.my_school() group by a.body) x;
  end if;
  return jsonb_build_object('prompt', coalesce(dd.body, body_), 'kind', coalesce(dd.kind, 'text'), 'options', dd.options, 'tally', tally);
end $$;
revoke all on function public.drop_today(date) from public, anon;
grant execute on function public.drop_today(date) to authenticated;
