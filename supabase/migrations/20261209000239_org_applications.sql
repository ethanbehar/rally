-- Clubs you apply to. A lot of clubs (student government, consulting and finance clubs, a cappella, the build
-- program) don't let you just join: you fill in an application, some get an interview, some a second round, and then
-- everyone hears back. This is that whole process:
--   cycle      one round of recruiting ("spring recruitment"): the questions, the positions you can pick, the rounds
--              after the application (reviews or interviews), and the deadline.
--   applying   the form, saved as you go until the deadline; you can withdraw.
--   reviewing  officers score each application 1–5 and leave notes only officers see.
--   rounds     officers move people on, back, or to a decision. Nothing reaches the applicant until an officer presses
--              "send updates": then everyone whose state changed hears, in one go (how clubs actually release results).
--   interviews officers post times for an interview round; once someone hears they're through, they pick a time
--              (or change it). They're reminded the day before.
--   accepted   people become members (and get the club's chats) when their acceptance is sent.
-- While a club has a cycle running, "join" on its page becomes "apply".

create table if not exists public.org_cycles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 60),
  about text check (about is null or char_length(about) <= 800),
  roles text[] not null default '{}',
  questions jsonb not null default '[]'::jsonb,   -- [{id, q, kind: short|long|choice, options: [..], required}]
  rounds jsonb not null default '[{"id": "apply", "title": "application", "kind": "review"}]'::jsonb,  -- [{id, title, kind: review|interview}]
  closes_at timestamptz,
  state text not null default 'open' check (state in ('draft', 'open', 'closed', 'done')),
  announced boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists org_cycles_one_live on public.org_cycles (org_id) where state in ('draft', 'open', 'closed');

create table if not exists public.org_applications (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.org_cycles (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  roles text[] not null default '{}',
  round int not null default 0,                   -- where officers have put them
  status text not null default 'active' check (status in ('active', 'accepted', 'declined', 'withdrawn')),
  shown_round int not null default 0,             -- what the applicant has been told
  shown_status text not null default 'active',
  message text check (message is null or char_length(message) <= 500),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cycle_id, user_id)
);
create index if not exists org_applications_user on public.org_applications (user_id);

create table if not exists public.org_app_reviews (
  app_id uuid not null references public.org_applications (id) on delete cascade,
  reviewer uuid not null references public.profiles (id) on delete cascade,
  score smallint check (score between 1 and 5),
  note text check (note is null or char_length(note) <= 600),
  updated_at timestamptz not null default now(),
  primary key (app_id, reviewer)
);

create table if not exists public.org_interview_slots (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references public.org_cycles (id) on delete cascade,
  round int not null,
  starts_at timestamptz not null,
  minutes int not null default 15 check (minutes between 5 and 180),
  place text check (place is null or char_length(place) <= 80),
  capacity int not null default 1 check (capacity between 1 and 20),
  created_by uuid references public.profiles (id) on delete set null
);
create index if not exists org_interview_slots_cycle on public.org_interview_slots (cycle_id, round, starts_at);

create table if not exists public.org_interview_bookings (
  app_id uuid not null references public.org_applications (id) on delete cascade,
  round int not null,
  slot_id uuid not null references public.org_interview_slots (id) on delete cascade,
  reminded boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (app_id, round)
);

alter table public.org_cycles enable row level security;
alter table public.org_applications enable row level security;
alter table public.org_app_reviews enable row level security;
alter table public.org_interview_slots enable row level security;
alter table public.org_interview_bookings enable row level security;

-- ---------- helpers ----------
create or replace function public.cycle_round_title(cy public.org_cycles, r int) returns text
language sql immutable as $$ select coalesce(cy.rounds -> r ->> 'title', 'round ' || (r + 1)) $$;

create or replace function public.cycle_round_kind(cy public.org_cycles, r int) returns text
language sql immutable as $$ select coalesce(cy.rounds -> r ->> 'kind', 'review') $$;

-- ---------- officers: set up a cycle ----------
create or replace function public.save_org_cycle(o uuid, c jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); cid uuid := nullif(c ->> 'id', '')::uuid; cur public.org_cycles; q jsonb; r jsonb;
  ttl text := btrim(coalesce(c ->> 'title', '')); ab text := nullif(btrim(coalesce(c ->> 'about', '')), '');
  rl text[]; qs jsonb := coalesce(c -> 'questions', '[]'::jsonb); rs jsonb := coalesce(c -> 'rounds', '[]'::jsonb);
  st text := coalesce(c ->> 'state', 'open'); cl timestamptz := nullif(c ->> 'closes_at', '')::timestamptz; used int;
  oname text;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if char_length(ttl) < 3 then raise exception 'give it a name, like "spring recruitment"'; end if;
  if st not in ('draft', 'open', 'closed', 'done') then raise exception 'unknown state'; end if;
  select coalesce(array_agg(left(btrim(x), 40)) filter (where btrim(x) <> ''), '{}') into rl from jsonb_array_elements_text(coalesce(c -> 'roles', '[]'::jsonb)) x;
  if cardinality(rl) > 12 then raise exception 'up to 12 positions'; end if;
  if jsonb_typeof(qs) <> 'array' or jsonb_array_length(qs) > 15 then raise exception 'up to 15 questions'; end if;
  for q in select * from jsonb_array_elements(qs) loop
    if char_length(coalesce(q ->> 'q', '')) not between 3 and 200 then raise exception 'each question needs 3 to 200 characters'; end if;
    if coalesce(q ->> 'kind', 'long') not in ('short', 'long', 'choice') then raise exception 'unknown question type'; end if;
    if q ->> 'kind' = 'choice' and jsonb_array_length(coalesce(q -> 'options', '[]'::jsonb)) not between 2 and 10 then raise exception 'a choice question needs 2 to 10 options'; end if;
    if public.text_flag(q ->> 'q', false) is not null then raise exception using errcode = 'P0001', message = 'reword a question'; end if;
  end loop;
  if jsonb_typeof(rs) <> 'array' or jsonb_array_length(rs) not between 1 and 6 then raise exception 'between 1 and 6 rounds'; end if;
  for r in select * from jsonb_array_elements(rs) loop
    if char_length(coalesce(r ->> 'title', '')) not between 2 and 40 then raise exception 'name each round'; end if;
    if coalesce(r ->> 'kind', 'review') not in ('review', 'interview') then raise exception 'unknown round type'; end if;
  end loop;
  if rs -> 0 ->> 'kind' = 'interview' then raise exception 'the first round is the application itself'; end if;
  if public.text_flag(ttl || ' ' || coalesce(ab, ''), false) is not null then raise exception using errcode = 'P0001', message = 'reword the name or the description'; end if;

  if cid is null then
    insert into public.org_cycles (org_id, title, about, roles, questions, rounds, closes_at, state, created_by)
    values (o, ttl, left(ab, 800), rl, qs, rs, cl, st, me) returning * into cur;
  else
    select * into cur from public.org_cycles where id = cid and org_id = o for update;
    if cur.id is null then raise exception 'not found'; end if;
    select max(round) into used from public.org_applications where cycle_id = cid and status <> 'withdrawn';
    if used is not null and used >= jsonb_array_length(rs) then raise exception 'someone is in a round you removed. move them first'; end if;
    update public.org_cycles set title = ttl, about = left(ab, 800), roles = rl, questions = qs, rounds = rs, closes_at = cl, state = st
     where id = cid returning * into cur;
  end if;

  -- the first time it opens, people who get the club's updates hear about it
  if cur.state = 'open' and not cur.announced then
    update public.org_cycles set announced = true where id = cur.id;
    select name into oname from public.orgs where id = o;
    perform public.notify(f.user_id, 'org_apply', oname || ' is taking applications', '/apply/' || cur.id,
                          cur.title || coalesce(' · due ' || to_char(cur.closes_at at time zone 'America/New_York', 'Mon FMDD'), ''))
      from public.org_follows f where f.org_id = o;
  end if;
  return cur.id;
end $$;
grant execute on function public.save_org_cycle(uuid, jsonb) to authenticated;

-- ---------- anyone: the club's current cycle, and where I am in it ----------
create or replace function public.org_cycle(o uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); cy public.org_cycles; a public.org_applications; off boolean := public.is_org_officer(o); mine jsonb; slots jsonb; bk jsonb;
begin
  select * into cy from public.org_cycles where org_id = o and state in ('draft', 'open', 'closed')
     and (state <> 'draft' or off) order by created_at desc limit 1;
  if cy.id is null then return null; end if;
  if not exists (select 1 from public.orgs g where g.id = o and (g.school_id = public.my_school() or off)) then return null; end if;
  select * into a from public.org_applications where cycle_id = cy.id and user_id = me;
  if a.id is not null then
    select jsonb_build_object('slot_id', s.id, 'starts_at', s.starts_at, 'minutes', s.minutes, 'place', s.place) into bk
      from public.org_interview_bookings b join public.org_interview_slots s on s.id = b.slot_id
     where b.app_id = a.id and b.round = a.shown_round;
    if a.shown_status = 'active' and public.cycle_round_kind(cy, a.shown_round) = 'interview' then
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'starts_at', s.starts_at, 'minutes', s.minutes, 'place', s.place) order by s.starts_at), '[]'::jsonb) into slots
        from public.org_interview_slots s
       where s.cycle_id = cy.id and s.round = a.shown_round and s.starts_at > now()
         and ((select count(*) from public.org_interview_bookings b where b.slot_id = s.id) < s.capacity or s.id::text = bk ->> 'slot_id');
    end if;
    mine := jsonb_build_object('id', a.id, 'answers', a.answers, 'roles', a.roles, 'round', a.shown_round,
      'status', case when a.status = 'withdrawn' then 'withdrawn' else a.shown_status end,
      'message', case when a.shown_status <> 'active' or a.shown_round > 0 then a.message end,
      'submitted_at', a.submitted_at, 'booking', bk, 'slots', coalesce(slots, '[]'::jsonb));
  end if;
  return jsonb_build_object('id', cy.id, 'org_id', cy.org_id, 'title', cy.title, 'about', cy.about, 'roles', cy.roles,
    'questions', cy.questions, 'rounds', cy.rounds, 'closes_at', cy.closes_at,
    'state', case when cy.state = 'open' and cy.closes_at is not null and cy.closes_at < now() then 'closed' else cy.state end,
    'mine', mine,
    'applicants', case when off then (select count(*) from public.org_applications x where x.cycle_id = cy.id and x.status <> 'withdrawn') end);
end $$;
grant execute on function public.org_cycle(uuid) to authenticated;

create or replace function public.cycle_org(cy uuid) returns uuid
language sql stable security definer set search_path = public as $$ select org_id from public.org_cycles where id = cy $$;
grant execute on function public.cycle_org(uuid) to authenticated;

-- ---------- applicants ----------
create or replace function public.submit_application(cy uuid, answers jsonb, roles text[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c public.org_cycles; q jsonb; v text; out jsonb := '{}'::jsonb; rl text[]; aid uuid; why text;
begin
  select * into c from public.org_cycles where id = cy;
  if c.id is null or not exists (select 1 from public.orgs g where g.id = c.org_id and g.school_id = public.my_school() and g.status <> 'suspended') then raise exception 'not found'; end if;
  if c.state <> 'open' or (c.closes_at is not null and c.closes_at < now()) then raise exception 'applications are closed'; end if;
  if exists (select 1 from public.org_members m where m.org_id = c.org_id and m.user_id = me and m.status = 'active') then raise exception 'you''re already a member'; end if;
  if exists (select 1 from public.org_applications x where x.cycle_id = cy and x.user_id = me and (x.round > 0 or x.status not in ('active', 'withdrawn'))) then
    raise exception 'your application is already being reviewed';
  end if;
  for q in select * from jsonb_array_elements(c.questions) loop
    v := left(btrim(coalesce(answers ->> (q ->> 'id'), '')), case q ->> 'kind' when 'short' then 200 else 2000 end);
    if v = '' and coalesce((q ->> 'required')::boolean, true) then raise exception using errcode = 'P0001', message = 'answer "' || left(q ->> 'q', 60) || '"'; end if;
    if q ->> 'kind' = 'choice' and v <> '' and not (coalesce(q -> 'options', '[]'::jsonb) ? v) then raise exception 'pick one of the options'; end if;
    if v <> '' then
      why := public.text_flag(v, false);
      if why is not null then raise exception using errcode = 'P0001', message = case why when 'slur' then 'that word isn''t allowed on rally' else 'one answer reads as aimed at someone · rally doesn''t allow that' end; end if;
      out := out || jsonb_build_object(q ->> 'id', v);
    end if;
  end loop;
  select coalesce(array_agg(x), '{}') into rl from unnest(coalesce(roles, '{}')) x where x = any (c.roles);
  if cardinality(c.roles) > 0 and cardinality(rl) = 0 then raise exception 'pick at least one position'; end if;
  insert into public.org_applications (cycle_id, org_id, user_id, answers, roles)
  values (cy, c.org_id, me, out, rl)
  on conflict (cycle_id, user_id) do update set answers = excluded.answers, roles = excluded.roles, status = 'active', shown_status = 'active',
    round = 0, shown_round = 0, updated_at = now(), submitted_at = case when org_applications.status = 'withdrawn' then now() else org_applications.submitted_at end
  returning id into aid;
  return aid;
end $$;
grant execute on function public.submit_application(uuid, jsonb, text[]) to authenticated;

create or replace function public.withdraw_application(a uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.org_applications set status = 'withdrawn', shown_status = 'withdrawn', updated_at = now()
   where id = a and user_id = auth.uid() and shown_status = 'active';
  if not found then raise exception 'nothing to withdraw'; end if;
  delete from public.org_interview_bookings where app_id = a;
end $$;
grant execute on function public.withdraw_application(uuid) to authenticated;

create or replace function public.book_interview(a uuid, s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.org_applications; c public.org_cycles; sl public.org_interview_slots; taken int; oname text; who text;
begin
  select * into x from public.org_applications where id = a and user_id = me;
  if x.id is null or x.shown_status <> 'active' then raise exception 'not found'; end if;
  select * into c from public.org_cycles where id = x.cycle_id;
  if public.cycle_round_kind(c, x.shown_round) <> 'interview' then raise exception 'there''s no interview in this round'; end if;
  select * into sl from public.org_interview_slots where id = s and cycle_id = c.id and round = x.shown_round for update;
  if sl.id is null then raise exception 'that time is gone'; end if;
  if sl.starts_at <= now() then raise exception 'that time has passed'; end if;
  select count(*) into taken from public.org_interview_bookings where slot_id = s and app_id <> a;
  if taken >= sl.capacity then raise exception 'someone just took that time. pick another'; end if;
  insert into public.org_interview_bookings (app_id, round, slot_id) values (a, x.shown_round, s)
  on conflict (app_id, round) do update set slot_id = excluded.slot_id, reminded = false, created_at = now();
  -- the officer who posted the time hears who's coming
  select name into oname from public.orgs where id = c.org_id;
  select full_name into who from public.profiles where id = me;
  perform public.notify(sl.created_by, 'org_apply', who || ' booked an interview', '/org/apps/' || c.org_id,
    oname || ' · ' || to_char(sl.starts_at at time zone 'America/New_York', 'Dy Mon FMDD, FMHH12:MI am'));
end $$;
grant execute on function public.book_interview(uuid, uuid) to authenticated;

create or replace function public.my_applications() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'cycle_id', c.id, 'org_id', g.id, 'org_name', g.name, 'logo_path', g.logo_path, 'color', g.color,
      'title', c.title, 'round', a.shown_round, 'round_title', public.cycle_round_title(c, a.shown_round),
      'round_kind', public.cycle_round_kind(c, a.shown_round), 'rounds', jsonb_array_length(c.rounds), 'status', a.shown_status,
      'interview', (select s.starts_at from public.org_interview_bookings b join public.org_interview_slots s on s.id = b.slot_id where b.app_id = a.id and b.round = a.shown_round))
      order by a.updated_at desc), '[]'::jsonb)
    from public.org_applications a join public.org_cycles c on c.id = a.cycle_id join public.orgs g on g.id = a.org_id
   where a.user_id = auth.uid() and a.shown_status <> 'withdrawn' and c.state <> 'draft'
     and (c.state <> 'done' or a.updated_at > now() - interval '60 days');
$$;
grant execute on function public.my_applications() to authenticated;

-- ---------- officers: the board ----------
create or replace function public.cycle_board(cy uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.org_cycles; me uuid := auth.uid();
begin
  select * into c from public.org_cycles where id = cy;
  if c.id is null or not public.is_org_officer(c.org_id) then raise exception 'officers only'; end if;
  return jsonb_build_object(
    'apps', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'user_id', a.user_id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'class_year', p.class_year,
        'answers', a.answers, 'roles', a.roles, 'round', a.round, 'status', a.status,
        'pending', (a.status <> 'withdrawn' and (a.round <> a.shown_round or a.status <> a.shown_status)),
        'message', a.message, 'submitted_at', a.submitted_at,
        'score', (select round(avg(r.score)::numeric, 1) from public.org_app_reviews r where r.app_id = a.id and r.score is not null),
        'reviews', (select count(*) from public.org_app_reviews r where r.app_id = a.id),
        'my_score', (select r.score from public.org_app_reviews r where r.app_id = a.id and r.reviewer = me),
        'my_note', (select r.note from public.org_app_reviews r where r.app_id = a.id and r.reviewer = me),
        'notes', (select coalesce(jsonb_agg(jsonb_build_object('who', q.full_name, 'score', r.score, 'note', r.note) order by r.updated_at), '[]'::jsonb)
                    from public.org_app_reviews r join public.profiles q on q.id = r.reviewer where r.app_id = a.id),
        'interview', (select jsonb_build_object('starts_at', s.starts_at, 'place', s.place, 'minutes', s.minutes)
                        from public.org_interview_bookings b join public.org_interview_slots s on s.id = b.slot_id where b.app_id = a.id and b.round = a.round)
      ) order by a.submitted_at), '[]'::jsonb)
      from public.org_applications a join public.profiles p on p.id = a.user_id where a.cycle_id = cy),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'round', s.round, 'starts_at', s.starts_at, 'minutes', s.minutes, 'place', s.place, 'capacity', s.capacity,
        'booked', (select coalesce(jsonb_agg(jsonb_build_object('app_id', b.app_id, 'full_name', p.full_name)), '[]'::jsonb)
                     from public.org_interview_bookings b join public.org_applications a on a.id = b.app_id join public.profiles p on p.id = a.user_id where b.slot_id = s.id))
      order by s.starts_at), '[]'::jsonb) from public.org_interview_slots s where s.cycle_id = cy));
end $$;
grant execute on function public.cycle_board(uuid) to authenticated;

create or replace function public.review_application(a uuid, score int, note text) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid; n text := nullif(btrim(coalesce(note, '')), '');
begin
  select org_id into o from public.org_applications where id = a;
  if o is null or not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if score is not null and score not between 1 and 5 then raise exception 'score 1 to 5'; end if;
  if score is null and n is null then delete from public.org_app_reviews where app_id = a and reviewer = auth.uid(); return; end if;
  insert into public.org_app_reviews (app_id, reviewer, score, note) values (a, auth.uid(), score, left(n, 600))
  on conflict (app_id, reviewer) do update set score = excluded.score, note = excluded.note, updated_at = now();
end $$;
grant execute on function public.review_application(uuid, int, text) to authenticated;

-- next: on to the next round · back: one round back · accept / decline: a decision · undo: back to undecided.
-- Nothing is sent here; see send_cycle_updates.
create or replace function public.move_applications(ids uuid[], act text, msg text default null) returns int
language plpgsql security definer set search_path = public as $$
declare a public.org_applications; c public.org_cycles; n int := 0; m text := nullif(btrim(coalesce(msg, '')), '');
begin
  if act not in ('next', 'back', 'accept', 'decline', 'undo') then raise exception 'unknown move'; end if;
  if m is not null and public.text_flag(m, false) is not null then raise exception using errcode = 'P0001', message = 'reword the message'; end if;
  for a in select * from public.org_applications where id = any (ids) and status <> 'withdrawn' for update loop
    select * into c from public.org_cycles where id = a.cycle_id;
    if not public.is_org_officer(c.org_id) then raise exception 'officers only'; end if;
    if act = 'next' and a.status = 'active' and a.round + 1 < jsonb_array_length(c.rounds) then
      update public.org_applications set round = round + 1, message = coalesce(left(m, 500), message), updated_at = now() where id = a.id; n := n + 1;
    elsif act = 'back' and a.status = 'active' and a.round > 0 then
      update public.org_applications set round = round - 1, updated_at = now() where id = a.id; n := n + 1;
    elsif act in ('accept', 'decline') and a.shown_status = 'active' then
      update public.org_applications set status = case act when 'accept' then 'accepted' else 'declined' end, message = coalesce(left(m, 500), message), updated_at = now() where id = a.id; n := n + 1;
    elsif act = 'undo' and a.status in ('accepted', 'declined') and a.shown_status = 'active' then
      update public.org_applications set status = 'active', updated_at = now() where id = a.id; n := n + 1;
    end if;
  end loop;
  return n;
end $$;
grant execute on function public.move_applications(uuid[], text, text) to authenticated;

-- Tell everyone whose state changed since the last send, all at once. Accepted people join the club.
create or replace function public.send_cycle_updates(cy uuid) returns int
language plpgsql security definer set search_path = public as $$
declare c public.org_cycles; a public.org_applications; n int := 0; oname text; nxt text; link text := '/apply/' || cy;
begin
  select * into c from public.org_cycles where id = cy;
  if c.id is null or not public.is_org_officer(c.org_id) then raise exception 'officers only'; end if;
  select name into oname from public.orgs where id = c.org_id;
  perform set_config('rally.bypass', 'on', true);
  for a in select * from public.org_applications where cycle_id = cy and status <> 'withdrawn' and (round <> shown_round or status <> shown_status) for update loop
    if a.status = 'accepted' then
      insert into public.org_members (org_id, user_id, status) values (c.org_id, a.user_id, 'active')
      on conflict (org_id, user_id) do update set status = 'active';
      insert into public.thread_members (thread_id, user_id) select t.id, a.user_id from public.threads t where t.org_id = c.org_id and not t.officers_only on conflict do nothing;
      delete from public.org_follows where org_id = c.org_id and user_id = a.user_id;
      perform public.notify(a.user_id, 'org_apply', 'you''re in: ' || oname, '/org/' || c.org_id, coalesce(a.message, 'welcome. you''re a member now, and the club''s chats are in social.'));
    elsif a.status = 'declined' then
      perform public.notify(a.user_id, 'org_apply', 'an update from ' || oname, link, coalesce(a.message, 'thanks for applying. they couldn''t offer you a spot this time.'));
    elsif a.round > a.shown_round then
      nxt := public.cycle_round_title(c, a.round);
      perform public.notify(a.user_id, 'org_apply', 'you''re through to ' || nxt || ' · ' || oname, link,
        case when public.cycle_round_kind(c, a.round) = 'interview' and exists (select 1 from public.org_interview_slots s where s.cycle_id = cy and s.round = a.round)
             then 'pick an interview time' else coalesce(a.message, 'more soon') end);
    end if;
    update public.org_applications set shown_round = round, shown_status = status where id = a.id;
    n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function public.send_cycle_updates(uuid) to authenticated;

-- times for an interview round: a run of back-to-back slots from a start time
create or replace function public.add_interview_slots(cy uuid, rnd int, starts timestamptz, how_many int, minutes int, place text, capacity int default 1) returns int
language plpgsql security definer set search_path = public as $$
declare c public.org_cycles; i int;
begin
  select * into c from public.org_cycles where id = cy;
  if c.id is null or not public.is_org_officer(c.org_id) then raise exception 'officers only'; end if;
  if public.cycle_round_kind(c, rnd) <> 'interview' then raise exception 'that round isn''t an interview'; end if;
  if how_many not between 1 and 40 or minutes not between 5 and 180 then raise exception '1 to 40 times, 5 to 180 minutes each'; end if;
  if starts < now() then raise exception 'pick a time that hasn''t passed'; end if;
  if (select count(*) from public.org_interview_slots where cycle_id = cy) + how_many > 300 then raise exception 'that''s a lot of interviews · up to 300'; end if;
  for i in 0 .. how_many - 1 loop
    insert into public.org_interview_slots (cycle_id, round, starts_at, minutes, place, capacity, created_by)
    values (cy, rnd, starts + make_interval(mins => i * minutes), minutes, left(nullif(btrim(coalesce(place, '')), ''), 80), greatest(1, least(20, coalesce(capacity, 1))), auth.uid());
  end loop;
  -- anyone already told they're in this round and still without a time hears there are times now
  perform public.notify(a.user_id, 'org_apply', 'interview times are up', '/apply/' || cy, (select name from public.orgs where id = c.org_id) || ' · pick one')
    from public.org_applications a where a.cycle_id = cy and a.shown_round = rnd and a.shown_status = 'active'
     and not exists (select 1 from public.org_interview_bookings b where b.app_id = a.id and b.round = rnd)
     and not exists (select 1 from public.org_interview_slots s where s.cycle_id = cy and s.round = rnd and s.starts_at < starts);
  return how_many;
end $$;
grant execute on function public.add_interview_slots(uuid, int, timestamptz, int, int, text, int) to authenticated;

create or replace function public.delete_interview_slot(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sl public.org_interview_slots; c public.org_cycles;
begin
  select * into sl from public.org_interview_slots where id = s;
  select * into c from public.org_cycles where id = sl.cycle_id;
  if c.id is null or not public.is_org_officer(c.org_id) then raise exception 'officers only'; end if;
  perform public.notify(a.user_id, 'org_apply', 'your interview time was cancelled', '/apply/' || c.id, (select name from public.orgs where id = c.org_id) || ' · pick another time')
    from public.org_interview_bookings b join public.org_applications a on a.id = b.app_id where b.slot_id = s;
  delete from public.org_interview_slots where id = s;
end $$;
grant execute on function public.delete_interview_slot(uuid) to authenticated;

-- the day before: a reminder for each booked interview
create or replace function public.interview_remind() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(a.user_id, 'org_apply', 'interview tomorrow · ' || g.name, '/apply/' || a.cycle_id,
           to_char(s.starts_at at time zone 'America/New_York', 'Dy FMHH12:MI am') || coalesce(' · ' || s.place, ''))
    from public.org_interview_bookings b join public.org_interview_slots s on s.id = b.slot_id
    join public.org_applications a on a.id = b.app_id join public.orgs g on g.id = a.org_id
   where not b.reminded and a.shown_status = 'active' and s.starts_at between now() + interval '2 hours' and now() + interval '26 hours';
  update public.org_interview_bookings b set reminded = true from public.org_interview_slots s
   where s.id = b.slot_id and not b.reminded and s.starts_at between now() + interval '2 hours' and now() + interval '26 hours';
end $$;
do $$ begin perform cron.schedule('rally-interview-remind', '17 * * * *', 'select public.interview_remind()'); exception when others then null; end $$;

-- while a club is taking applications, joining goes through the application
create or replace function public.org_takes_applications(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_cycles c where c.org_id = o and c.state in ('open', 'closed'))
$$;
grant execute on function public.org_takes_applications(uuid) to authenticated;

create or replace function public.join_org_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('rally.bypass', true) = 'on' or auth.uid() is null then return new; end if;
  if new.user_id = auth.uid() and new.status in ('active', 'requested') and public.org_takes_applications(new.org_id)
     and not exists (select 1 from public.org_members m where m.org_id = new.org_id and m.user_id = new.user_id and m.status in ('active', 'invited'))
     and not public.is_org_officer(new.org_id) then
    raise exception using errcode = 'P0001', message = 'this club takes applications · apply instead';
  end if;
  return new;
end $$;
drop trigger if exists join_org_guard on public.org_members;
create trigger join_org_guard before insert or update of status on public.org_members for each row execute function public.join_org_guard();

-- a page block that shows the cycle: "applications open · due mar 3", the rounds, and the apply button
create or replace function public.update_org_page(o uuid, new_tagline text, new_about text, new_page jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare s jsonb;
  kinds text[] := array['text','note','faq','list','meetings','contact','spaces','photos','stats','team','quotes','timeline','buttons','events','video','sponsors','join','pages','trips','plans','hours','socials','countdown','past','apply','goal','subteams','official'];
  once text[] := array['join','plans','socials','stats','events','hours','countdown','past','apply','goal','subteams','official'];
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  new_page := coalesce(new_page, '{}'::jsonb) - 'links';
  if pg_column_size(new_page) > 300000 then raise exception 'that page is too big. shorten a block or two'; end if;
  if jsonb_typeof(coalesce(new_page -> 'sections', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'sections', '[]'::jsonb)) > 80 then raise exception 'up to 80 blocks'; end if;
  if jsonb_typeof(coalesce(new_page -> 'tabs', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'tabs', '[]'::jsonb)) > 36 then raise exception 'too many pages'; end if;
  if (select count(*) from jsonb_array_elements(coalesce(new_page -> 'tabs', '[]'::jsonb)) t where not coalesce((t ->> 'inner')::boolean, false)) > 6 then raise exception 'up to 6 pages in the top bar'; end if;
  if jsonb_typeof(coalesce(new_page -> 'banners', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(new_page -> 'banners', '[]'::jsonb)) > 5 then raise exception 'up to 6 banner pictures'; end if;
  for s in select * from jsonb_array_elements(coalesce(new_page -> 'sections', '[]'::jsonb)) loop
    if not (s ->> 'kind') = any (kinds) then raise exception 'unknown block'; end if;
    if jsonb_array_length(coalesce(s -> 'items', '[]'::jsonb)) > 30 then raise exception 'up to 30 rows in a block'; end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(coalesce(new_page -> 'sections', '[]'::jsonb)) x
              where (x ->> 'kind') = any (once) group by x ->> 'kind', coalesce(x ->> 'tab', '') having count(*) > 1)
    then raise exception 'that block can only be on a page once'; end if;
  update public.orgs set tagline = nullif(left(trim(coalesce(new_tagline, '')), 40), ''), about = nullif(left(trim(coalesce(new_about, '')), 2000), ''), page = new_page where id = o;
end $$;

-- Club page colours come from the app's own palette now (Ethan, Dec 9: the teal, green and purple didn't match).
-- Old picks move to the nearest one.
update public.orgs set page = jsonb_set(page, '{accent}', to_jsonb(case lower(page ->> 'accent')
    when '#c4747a' then '#9A565C' when '#3d7480' then '#3D5C68' when '#2f6e9b' then '#3D5C68' when '#6b5b95' then '#8E3447'
    when '#5e7a52' then '#3D5C68' when '#8a6d3b' then '#7E5210' when '#b8623a' then '#80522F' else page ->> 'accent' end))
 where page ? 'accent' and lower(page ->> 'accent') in ('#c4747a', '#3d7480', '#2f6e9b', '#6b5b95', '#5e7a52', '#8a6d3b', '#b8623a');
