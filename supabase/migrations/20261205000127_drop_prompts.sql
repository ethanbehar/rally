-- The daily drop's questions live here now, so rally's team (admins and moderators) can add, edit and take them out
-- from the admin page instead of a list in the app. Each day gets its question once, kept with the day, so editing
-- the list later never changes what a past day asked. New days take the question used least recently.
create table if not exists public.drop_prompts (
  id         uuid primary key default gen_random_uuid(),
  body       text not null check (char_length(btrim(body)) between 3 and 120),
  position   int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.drop_prompts enable row level security;

create table if not exists public.drop_days (
  day       date primary key,
  prompt_id uuid references public.drop_prompts (id) on delete set null,
  body      text not null
);
alter table public.drop_days enable row level security;

insert into public.drop_prompts (position, body)
select v.p, v.b from (values
  (1, 'rate your sleep schedule out of 10. no lying'),
  (2, 'the most unhinged thing you''ve seen on campus this week'),
  (3, 'your toxic trait as a roommate'),
  (4, 'describe your week as a movie title'),
  (5, 'the most overrated spot on campus'),
  (6, 'a class you''d tell literally anyone to take'),
  (7, 'the worst advice you''ve ever actually followed'),
  (8, 'your go-to order at the closest food place'),
  (9, 'what''s your 3am thought going to be tonight'),
  (10, 'who on campus deserves a raise'),
  (11, 'confess a campus crime (small ones only)'),
  (12, 'the song that plays when you walk into a room'),
  (13, 'what''s in your backpack that shouldn''t be'),
  (14, 'rank the dining halls. go'),
  (15, 'the last thing you googled'),
  (16, 'your most-used excuse for skipping something'),
  (17, 'the best free thing on campus'),
  (18, 'something you''re lowkey proud of this week'),
  (19, 'a hill you will die on'),
  (20, 'what would your autobiography be called'),
  (21, 'if campus had a theme song, what is it'),
  (22, 'who''s the main character on your floor'),
  (23, 'best study spot that isn''t the library'),
  (24, 'something you pretend to understand'),
  (25, 'your screen time today. be honest'),
  (26, 'a skill you''d trade your gpa for'),
  (27, 'the weirdest thing in your room right now'),
  (28, 'the best thing that happened to you today'),
  (29, 'your ideal saturday on a $10 budget'),
  (30, 'which professor would win in a fight'),
  (31, 'what you''d do with a snow day tomorrow'),
  (32, 'the class you secretly love'),
  (33, 'your red flag in a group project'),
  (34, 'the last text you sent, no context'),
  (35, 'the snack getting you through this week'),
  (36, 'a tradition this school needs'),
  (37, 'the most underrated building on campus'),
  (38, 'the one 8am you''d cancel forever'),
  (39, 'your comfort rewatch right now'),
  (40, 'the best thing you''ve bought for under $5'),
  (41, 'a hot take you''ll defend in the replies'),
  (42, 'what you''re avoiding doing right now'),
  (43, 'who taught you something this week'),
  (44, 'a major you''d try if grades didn''t count'),
  (45, 'your dream campus food truck'),
  (46, 'what''s the move tonight'),
  (47, 'your most chaotic group chat, in three words'),
  (48, 'what freshman you needed to hear'),
  (49, 'one thing to do here before you graduate'),
  (50, 'a smell that reminds you of home'),
  (51, 'your most controversial food opinion'),
  (52, 'if your dorm had a mascot, what is it'),
  (53, 'the funniest thing a professor said this semester'),
  (54, 'the building you''d hide in during a zombie outbreak'),
  (55, 'your current villain origin story'),
  (56, 'the best nap spot on campus'),
  (57, 'a compliment you still think about'),
  (58, 'your walk-to-class soundtrack'),
  (59, 'what you''d fix here with a million dollars'),
  (60, 'the last thing that made you actually laugh')
) v(p, b)
where not exists (select 1 from public.drop_prompts);

-- the question for a day: the one already picked, or the least recently used one (picked now and kept)
create or replace function public.drop_prompt(d date default (now() at time zone 'America/New_York')::date) returns text
language plpgsql security definer set search_path = public as $$
declare got text; pid uuid; pbody text;
begin
  select body into got from drop_days where day = d;
  if got is not null then return got; end if;
  if d > (now() at time zone 'America/New_York')::date then return null; end if;
  select p.id, p.body into pid, pbody from drop_prompts p
   order by (select max(x.day) from drop_days x where x.prompt_id = p.id) nulls first, p.position, p.created_at
   limit 1;
  if pid is null then return 'what''s the move tonight'; end if;
  insert into drop_days (day, prompt_id, body) values (d, pid, pbody) on conflict (day) do nothing;
  select body into got from drop_days where day = d;
  return got;
end $$;

-- the admin list: every question, when it was last asked, and the next few days' picks
create or replace function public.drop_prompts_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public.is_mod() then coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'last', (select max(x.day) from drop_days x where x.prompt_id = p.id),
                                        'times', (select count(*) from drop_days x where x.prompt_id = p.id)) order by p.position, p.created_at)
      from drop_prompts p), '[]'::jsonb) end
$$;

create or replace function public.drop_prompt_save(i uuid, b text) returns uuid
language plpgsql security definer set search_path = public as $$
declare out uuid;
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  b := lower(btrim(b));
  if char_length(b) < 3 or char_length(b) > 120 then raise exception 'keep it between 3 and 120 characters'; end if;
  if i is null then
    insert into drop_prompts (body, position, created_by) values (b, coalesce((select max(position) from drop_prompts), 0) + 1, auth.uid()) returning id into out;
  else
    update drop_prompts set body = b where id = i returning id into out;
    -- today's question changes too if it's the one being edited (past days keep what they asked)
    update drop_days set body = b where prompt_id = i and day = (now() at time zone 'America/New_York')::date;
  end if;
  return out;
end $$;

create or replace function public.drop_prompt_delete(i uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  delete from drop_prompts where id = i;
end $$;

revoke all on function public.drop_prompt(date), public.drop_prompts_admin(), public.drop_prompt_save(uuid, text), public.drop_prompt_delete(uuid) from public, anon;
grant execute on function public.drop_prompt(date), public.drop_prompts_admin(), public.drop_prompt_save(uuid, text), public.drop_prompt_delete(uuid) to authenticated;

-- anyone signed in can see which question a past day asked (the drop page's "this week")
drop policy if exists drop_days_read on public.drop_days;
create policy drop_days_read on public.drop_days for select to authenticated using (true);
grant select on public.drop_days to authenticated;
