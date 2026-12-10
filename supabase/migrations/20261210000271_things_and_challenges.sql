-- Things to do, as a catalog, and challenges.
--
-- THINGS: "skiing", "thrifting", "sunrise hike", "stargazing". A thing isn't a place: the places where you can do
-- it hang under it (they're the places whose activity matches), and some things need no place at all. The catalog
-- ranks things by what people actually post (photos in the last 60 days count most), then by how many people have
-- done them and want to. Anyone can add a thing; mods can hide one.
--
-- CHALLENGES: Strava-style goals you join. Three kinds:
--   days    do it on N different days (tap once a day, honor system; "outside an hour a day")
--   amount  add up to a number you log (miles walked)
--   count   counts itself from what you post (try 10 new things, 5 new places, go skiing 3 times)
-- Progress counts from when you join, inside the challenge's dates if it has them. Mods make school-wide ones,
-- officers make their club's. A sponsor line exists for later; nothing sells it yet.

-- THINGS ---------------------------------------------------------------------------------------------------------
create table if not exists public.things (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 24),
  category   text not null default 'chill' check (category in ('outdoors', 'active', 'food', 'night', 'culture', 'chill', 'seasonal')),
  blurb      text check (char_length(blurb) <= 140),
  anywhere   boolean not null default false,          -- needs no particular place
  months     int[],                                   -- in season these months (1-12); null = any time
  sample_up  int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists things_name on public.things (school_id, lower(name));
alter table public.things enable row level security;
drop policy if exists things_read on public.things;
create policy things_read on public.things for select to authenticated using (school_id = public.my_school() and not hidden);

create table if not exists public.thing_votes (thing_id uuid references public.things (id) on delete cascade, user_id uuid references public.profiles (id) on delete cascade, created_at timestamptz not null default now(), primary key (thing_id, user_id));
alter table public.thing_votes enable row level security;
alter table public.bucket_items add column if not exists thing_id uuid references public.things (id) on delete set null;
alter table public.visits add column if not exists thing_id uuid references public.things (id) on delete set null;
create index if not exists visits_thing on public.visits (thing_id, created_at desc) where thing_id is not null;

create or replace function public.thing_cat(place_cat text) returns text language sql immutable as $$
  select case place_cat when 'outdoors' then 'outdoors' when 'fitness' then 'active' when 'food' then 'food' when 'coffee' then 'food' when 'night' then 'night' else 'chill' end
$$;

-- every activity at a place is a thing in the catalog, and a visit names its thing
create or replace function public.place_acts_thing() returns trigger language plpgsql security definer set search_path = public as $$
declare s uuid; cat text;
begin
  select school_id, public.thing_cat(category) into s, cat from places where id = new.place_id;
  insert into things (school_id, name, category, created_by) values (s, lower(trim(new.label)), cat, new.created_by) on conflict (school_id, lower(name)) do nothing;
  return null;
end $$;
drop trigger if exists place_acts_thing on public.place_acts;
create trigger place_acts_thing after insert on public.place_acts for each row execute function public.place_acts_thing();

create or replace function public.visits_thing() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.thing_id is null and new.activity is not null then
    select id into new.thing_id from things where school_id = new.school_id and lower(name) = lower(new.activity);
  end if;
  return new;
end $$;
drop trigger if exists visits_thing on public.visits;
create trigger visits_thing before insert on public.visits for each row execute function public.visits_thing();

-- the catalog
create or replace function public.things_catalog() returns jsonb language sql stable security definer set search_path = public as $$
  with t as (
    select th.*,
      (select count(*) from visits v where v.thing_id = th.id and v.image_path is not null and v.created_at > now() - interval '60 days') as fresh,
      (select count(distinct v.author_id) from visits v where v.thing_id = th.id) as people,
      (select count(*) from place_acts a join places p on p.id = a.place_id where p.school_id = th.school_id and not p.hidden and lower(a.label) = lower(th.name)) as places,
      th.sample_up + (select count(*) from thing_votes x where x.thing_id = th.id) as up,
      th.months is null or extract(month from now())::int = any (th.months) as in_season
    from things th where th.school_id = public.my_school() and not th.hidden
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'category', t.category, 'blurb', t.blurb, 'anywhere', t.anywhere, 'in_season', t.in_season, 'seasonal', t.months is not null,
      'fresh', t.fresh, 'people', t.people, 'places', t.places, 'up', t.up,
      'photo', (select v.image_path from visits v where v.thing_id = t.id and v.image_path is not null order by v.created_at desc limit 1),
      'place_photo', (select p.image_path from place_acts a join places p on p.id = a.place_id where p.school_id = t.school_id and lower(a.label) = lower(t.name) and p.image_path is not null order by p.rank nulls last limit 1),
      'voted', exists (select 1 from thing_votes x where x.thing_id = t.id and x.user_id = auth.uid()),
      'saved', exists (select 1 from bucket_items b where b.thing_id = t.id and b.user_id = auth.uid() and b.done_at is null),
      'done', exists (select 1 from visits v where v.thing_id = t.id and v.author_id = auth.uid()),
      'friends', coalesce((select jsonb_agg(f) from (select distinct on (v.author_id) p.id, p.full_name, p.avatar_path from visits v join profiles p on p.id = v.author_id
          where v.thing_id = t.id and v.author_id <> auth.uid() and public.are_friends(auth.uid(), v.author_id) order by v.author_id, v.created_at desc limit 3) f), '[]'))
    order by (t.fresh * 3 + t.people * 2 + t.up + case when t.in_season and t.months is not null then 6 else 0 end) desc, t.name), '[]')
  from t where t.in_season or t.fresh > 0
$$;

create or replace function public.thing_page(t uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare th things;
begin
  select * into th from things where id = t and school_id = public.my_school() and not hidden;
  if th.id is null then return null; end if;
  return jsonb_build_object('id', th.id, 'name', th.name, 'category', th.category, 'blurb', th.blurb, 'anywhere', th.anywhere, 'months', th.months,
    'up', th.sample_up + (select count(*) from thing_votes x where x.thing_id = t), 'voted', exists (select 1 from thing_votes x where x.thing_id = t and x.user_id = auth.uid()),
    'saved', exists (select 1 from bucket_items b where b.thing_id = t and b.user_id = auth.uid() and b.done_at is null),
    'done', exists (select 1 from visits v where v.thing_id = t and v.author_id = auth.uid()),
    'people', (select count(distinct author_id) from visits where thing_id = t),
    'photos', coalesce((select jsonb_agg(x order by x ->> 'at' desc) from (
        select jsonb_build_object('id', v.id, 'image_path', v.image_path, 'caption', v.caption, 'at', v.created_at, 'place', case when v.place_id is not null then v.place end, 'place_id', v.place_id,
          'by', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path)) x
        from visits v join profiles p on p.id = v.author_id where v.thing_id = t and v.image_path is not null and p.deleted_at is null order by v.created_at desc limit 30) z), '[]'),
    'places', coalesce((select jsonb_agg(x order by (x ->> 'went')::int desc, (x ->> 'up')::int desc) from (
        select jsonb_build_object('id', pl.id, 'name', pl.name, 'area', pl.area, 'image_path', pl.image_path, 'cover', public.place_cover(pl.id), 'lat', pl.lat, 'lng', pl.lng, 'when_text', pl.when_text,
          'up', a.sample_up + (select count(*) from place_act_votes v where v.act_id = a.id),
          'went', (select count(distinct v.author_id) from visits v where v.place_id = pl.id and v.thing_id = t)) x
        from place_acts a join places pl on pl.id = a.place_id where pl.school_id = th.school_id and not pl.hidden and lower(a.label) = lower(th.name)) z), '[]'),
    'challenges', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'goal', c.goal, 'unit', c.unit)) from challenges c
        where c.thing_name is not null and lower(c.thing_name) = lower(th.name) and not c.hidden and (c.school_id is null or c.school_id = th.school_id) and (c.ends_at is null or c.ends_at > now())), '[]'));
end $$;

-- "i did this": with a place it's a check-in there; without one it's just the thing
create or replace function public.thing_do(t uuid, p uuid default null, img text default null, cap text default null, la double precision default null, ln double precision default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare th things; vid uuid;
begin
  select * into th from things where id = t and school_id = public.my_school() and not hidden;
  if th.id is null then raise exception 'not found'; end if;
  if p is not null then return public.place_check_in(p, th.name, img, cap, la, ln); end if;
  if (select count(*) from visits where author_id = auth.uid() and created_at > now() - interval '1 day') >= 12 then raise exception 'that''s a lot for one day'; end if;
  insert into visits (place, category, caption, image_path, activity, thing_id)
  values (th.name, case th.category when 'outdoors' then 'outdoors' when 'active' then 'fitness' when 'food' then 'food' when 'night' then 'night' else 'other' end,
          nullif(left(btrim(coalesce(cap, '')), 200), ''), img, left(th.name, 24), t) returning id into vid;
  update bucket_items set done_at = now() where user_id = auth.uid() and thing_id = t and done_at is null;
  return vid;
end $$;

create or replace function public.thing_add(name_ text, cat text default 'chill', blurb_ text default null, anywhere_ boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid; n text := lower(btrim(coalesce(name_, '')));
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if char_length(n) < 2 or char_length(n) > 24 then raise exception 'keep it to 24 letters'; end if;
  select id into id_ from things where school_id = public.my_school() and lower(name) = n;
  if id_ is not null then update things set hidden = false where id = id_ and hidden and created_by = auth.uid(); return id_; end if;
  if (select count(*) from things where created_by = auth.uid() and created_at > now() - interval '1 day') >= 5 then raise exception 'that''s plenty for today'; end if;
  insert into things (school_id, name, category, blurb, anywhere, created_by)
  values (public.my_school(), n, case when cat in ('outdoors', 'active', 'food', 'night', 'culture', 'chill', 'seasonal') then cat else 'chill' end, nullif(left(btrim(coalesce(blurb_, '')), 140), ''), coalesce(anywhere_, false), auth.uid())
  returning id into id_;
  return id_;
end $$;

create or replace function public.thing_vote(t uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if on_ then insert into thing_votes (thing_id, user_id) select t, auth.uid() where exists (select 1 from things where id = t and school_id = public.my_school()) on conflict do nothing;
  else delete from thing_votes where thing_id = t and user_id = auth.uid(); end if;
end $$;

create or replace function public.thing_save(t uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select name into n from things where id = t and school_id = public.my_school();
  if n is null then raise exception 'not found'; end if;
  if on_ then insert into bucket_items (label, thing_id) values (left(n, 60), t) on conflict (user_id, label) do update set thing_id = excluded.thing_id, done_at = null;
  else delete from bucket_items where user_id = auth.uid() and thing_id = t and done_at is null; end if;
end $$;

create or replace function public.thing_hide(t uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not ((public.is_mod(auth.uid()) and exists (select 1 from things where id = t and school_id = public.my_school())) or public.is_admin(auth.uid())) then raise exception 'campus mods only'; end if;
  update things set hidden = true where id = t;
  insert into admin_log (actor_id, role, tbl, op, row_id, summary) values (auth.uid(), case when public.is_admin() then 'admin' else 'mod' end, 'thing', 'remove', t::text, 'hidden by a mod');
end $$;

-- CHALLENGES -----------------------------------------------------------------------------------------------------
create table if not exists public.challenges (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid references public.schools (id) on delete cascade,   -- null: every school has it
  org_id       uuid references public.orgs (id) on delete cascade,
  title        text not null check (char_length(title) between 2 and 60),
  blurb        text check (char_length(blurb) <= 300),
  cover_path   text,
  kind         text not null check (kind in ('days', 'amount', 'count')),
  goal         numeric not null check (goal > 0 and goal <= 100000),
  unit         text not null default 'days' check (char_length(unit) between 1 and 16),
  counts       text check (counts in ('posts', 'things', 'places')),   -- for count: any post, distinct things, distinct places
  thing_name   text check (char_length(thing_name) <= 24),            -- for count: only posts of this thing
  months       int[],                                                  -- shown in these months only
  starts_at    timestamptz,
  ends_at      timestamptz,
  sponsor_name text check (char_length(sponsor_name) <= 60),
  sponsor_url  text,
  created_by   uuid references public.profiles (id) on delete set null,
  hidden       boolean not null default false,
  sort         int not null default 0,
  created_at   timestamptz not null default now()
);
alter table public.challenges enable row level security;
create table if not exists public.challenge_members (
  challenge_id uuid references public.challenges (id) on delete cascade,
  user_id      uuid references public.profiles (id) on delete cascade,
  joined_at    timestamptz not null default now(),
  done_at      timestamptz,
  primary key (challenge_id, user_id)
);
alter table public.challenge_members enable row level security;
create table if not exists public.challenge_logs (
  id           uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  day          date not null default (now() at time zone 'America/New_York')::date,
  amount       numeric not null default 1 check (amount > 0 and amount <= 1000),
  note         text check (char_length(note) <= 140),
  image_path   text,
  created_at   timestamptz not null default now()
);
create index if not exists challenge_logs_user on public.challenge_logs (challenge_id, user_id, day);
alter table public.challenge_logs enable row level security;

create or replace function public.challenge_visible(c challenges) returns boolean language sql stable as $$
  select not c.hidden and (c.school_id is null or c.school_id = public.my_school())
     and (c.org_id is null or exists (select 1 from orgs g where g.id = c.org_id and g.school_id = public.my_school()))
$$;

-- where someone is on a challenge
create or replace function public.challenge_progress(cid uuid, u uuid) returns numeric language plpgsql stable security definer set search_path = public as $$
declare c challenges; since timestamptz; upto timestamptz;
begin
  select * into c from challenges where id = cid;
  select greatest(m.joined_at, coalesce(c.starts_at, m.joined_at)) into since from challenge_members m where m.challenge_id = cid and m.user_id = u;
  if since is null then return 0; end if;
  upto := coalesce(c.ends_at, 'infinity');
  if c.kind = 'days' then
    return (select count(distinct day) from challenge_logs where challenge_id = cid and user_id = u and created_at >= since and created_at <= upto);
  elsif c.kind = 'amount' then
    return coalesce((select sum(amount) from challenge_logs where challenge_id = cid and user_id = u and created_at >= since and created_at <= upto), 0);
  else
    return (select case coalesce(c.counts, 'posts') when 'things' then count(distinct coalesce(v.thing_id::text, lower(v.activity))) when 'places' then count(distinct v.place_id) else count(*) end
              from visits v where v.author_id = u and v.created_at >= since and v.created_at <= upto
               and (c.thing_name is null or lower(v.activity) = lower(c.thing_name))
               and (coalesce(c.counts, 'posts') <> 'places' or v.place_id is not null)
               and (coalesce(c.counts, 'posts') <> 'things' or v.activity is not null or v.thing_id is not null));
  end if;
end $$;

-- finishing: mark it, tell them, once
create or replace function public.challenge_check_done(cid uuid, u uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare c challenges;
begin
  select * into c from challenges where id = cid;
  if exists (select 1 from challenge_members where challenge_id = cid and user_id = u and done_at is null) and public.challenge_progress(cid, u) >= c.goal then
    update challenge_members set done_at = now() where challenge_id = cid and user_id = u;
    perform public.notify(u, 'system', 'you finished ' || c.title, '/challenge/' || cid, 'it''s on your profile now');
    return true;
  end if;
  return false;
end $$;

-- a post can finish a count challenge
create or replace function public.visits_challenges() returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select m.challenge_id from challenge_members m join challenges c on c.id = m.challenge_id where m.user_id = new.author_id and m.done_at is null and c.kind = 'count' loop
    perform public.challenge_check_done(r.challenge_id, new.author_id);
  end loop;
  return null;
end $$;
drop trigger if exists visits_challenges on public.visits;
create trigger visits_challenges after insert on public.visits for each row execute function public.visits_challenges();

create or replace function public.challenge_card(c challenges) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'blurb', c.blurb, 'cover_path', c.cover_path, 'kind', c.kind, 'goal', c.goal, 'unit', c.unit, 'counts', c.counts, 'thing_name', c.thing_name,
    'starts_at', c.starts_at, 'ends_at', c.ends_at, 'sponsor_name', c.sponsor_name, 'sponsor_url', c.sponsor_url,
    'org', (select jsonb_build_object('id', g.id, 'name', g.name, 'logo_path', g.logo_path, 'color', g.color) from orgs g where g.id = c.org_id),
    'people', (select count(*) from challenge_members m join profiles p on p.id = m.user_id where m.challenge_id = c.id and (c.school_id is not null or p.school_id = public.my_school())),
    'done_n', (select count(*) from challenge_members m join profiles p on p.id = m.user_id where m.challenge_id = c.id and m.done_at is not null and (c.school_id is not null or p.school_id = public.my_school())),
    'joined', exists (select 1 from challenge_members m where m.challenge_id = c.id and m.user_id = auth.uid()),
    'done_at', (select done_at from challenge_members m where m.challenge_id = c.id and m.user_id = auth.uid()),
    'mine', public.challenge_progress(c.id, auth.uid()),
    'today', exists (select 1 from challenge_logs l where l.challenge_id = c.id and l.user_id = auth.uid() and l.day = (now() at time zone 'America/New_York')::date),
    'friends', coalesce((select jsonb_agg(f) from (select p.id, p.full_name, p.avatar_path from challenge_members m join profiles p on p.id = m.user_id
        where m.challenge_id = c.id and m.user_id <> auth.uid() and public.are_friends(auth.uid(), m.user_id) limit 3) f), '[]'))
$$;

create or replace function public.challenges_list() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.challenge_card(c) order by (exists (select 1 from challenge_members m where m.challenge_id = c.id and m.user_id = auth.uid() and m.done_at is null)) desc,
      c.org_id is not null desc, c.sort, c.created_at desc), '[]')
  from challenges c
  where public.challenge_visible(c) and (c.ends_at is null or c.ends_at > now() - interval '3 days')
    and (c.months is null or extract(month from now())::int = any (c.months) or exists (select 1 from challenge_members m where m.challenge_id = c.id and m.user_id = auth.uid()))
$$;

create or replace function public.challenge_page(cid uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c challenges; global_ boolean;
begin
  select * into c from challenges where id = cid;
  if c.id is null or not public.challenge_visible(c) then return null; end if;
  global_ := c.school_id is null;
  return public.challenge_card(c) || jsonb_build_object(
    'can_edit', (c.org_id is not null and public.is_org_officer(c.org_id, auth.uid())) or (c.school_id is not null and public.is_mod(auth.uid())) or public.is_admin(auth.uid()),
    'streak', (with d as (select distinct day from challenge_logs where challenge_id = cid and user_id = auth.uid()),
                    g as (select day, day - (row_number() over (order by day))::int as grp from d)
               select coalesce(max(n), 0) from (select count(*) n, max(day) last from g group by grp) s where s.last >= (now() at time zone 'America/New_York')::date - 1),
    'log', coalesce((select jsonb_agg(jsonb_build_object('day', l.day, 'amount', l.amount, 'note', l.note) order by l.day desc) from (select * from challenge_logs where challenge_id = cid and user_id = auth.uid() order by day desc limit 40) l), '[]'),
    -- the leaderboard: at your school for global challenges, else everyone in it
    'board', coalesce((select jsonb_agg(x order by (x ->> 'n')::numeric desc, x ->> 'done_at' nulls last) from (
        select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'n', public.challenge_progress(cid, p.id), 'done_at', m.done_at, 'friend', public.are_friends(auth.uid(), p.id)) x
        from challenge_members m join profiles p on p.id = m.user_id where m.challenge_id = cid and p.deleted_at is null and (not global_ or p.school_id = public.my_school()) limit 200) z), '[]'));
end $$;

create or replace function public.challenge_join(cid uuid, on_ boolean) returns void language plpgsql security definer set search_path = public as $$
declare c challenges;
begin
  select * into c from challenges where id = cid;
  if c.id is null or not public.challenge_visible(c) then raise exception 'not found'; end if;
  if on_ then
    if c.ends_at is not null and c.ends_at < now() then raise exception 'this one''s over'; end if;
    insert into challenge_members (challenge_id, user_id) values (cid, auth.uid()) on conflict do nothing;
  else
    delete from challenge_members where challenge_id = cid and user_id = auth.uid();
    delete from challenge_logs where challenge_id = cid and user_id = auth.uid();
  end if;
end $$;

-- days: once a day ("did it today"); amount: add what you did today (miles)
create or replace function public.challenge_log(cid uuid, amount_ numeric default 1, note_ text default null, img text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c challenges; today date := (now() at time zone 'America/New_York')::date; fin boolean;
begin
  select * into c from challenges where id = cid;
  if not exists (select 1 from challenge_members where challenge_id = cid and user_id = auth.uid()) then raise exception 'join it first'; end if;
  if c.kind = 'count' then raise exception 'this one counts itself from what you post'; end if;
  if c.ends_at is not null and c.ends_at < now() then raise exception 'this one''s over'; end if;
  if c.starts_at is not null and c.starts_at > now() then raise exception 'it hasn''t started yet'; end if;
  if c.kind = 'days' then
    if exists (select 1 from challenge_logs where challenge_id = cid and user_id = auth.uid() and day = today) then raise exception 'already counted today'; end if;
    insert into challenge_logs (challenge_id, user_id, day, amount, note, image_path) values (cid, auth.uid(), today, 1, nullif(left(btrim(coalesce(note_, '')), 140), ''), img);
  else
    if amount_ is null or amount_ <= 0 or amount_ > 200 then raise exception 'that number doesn''t look right'; end if;
    if coalesce((select sum(amount) from challenge_logs where challenge_id = cid and user_id = auth.uid() and day = today), 0) + amount_ > 200 then raise exception 'that''s a lot for one day'; end if;
    insert into challenge_logs (challenge_id, user_id, day, amount, note, image_path) values (cid, auth.uid(), today, amount_, nullif(left(btrim(coalesce(note_, '')), 140), ''), img);
  end if;
  fin := public.challenge_check_done(cid, auth.uid());
  return jsonb_build_object('progress', public.challenge_progress(cid, auth.uid()), 'done', fin);
end $$;

-- make or edit: mods for their school, officers for their club, admins anything
create or replace function public.challenge_save(cid uuid, f jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare o uuid := nullif(f ->> 'org_id', '')::uuid; c challenges; id_ uuid;
begin
  if cid is not null then
    select * into c from challenges where id = cid;
    if c.id is null then raise exception 'not found'; end if;
    o := c.org_id;
  end if;
  if not ((o is not null and public.is_org_officer(o, auth.uid())) or (o is null and public.is_mod(auth.uid())) or public.is_admin(auth.uid())) then raise exception 'mods and club officers only'; end if;
  if (f ->> 'kind') not in ('days', 'amount', 'count') then raise exception 'pick a kind'; end if;
  if cid is null then
    insert into challenges (school_id, org_id, title, blurb, cover_path, kind, goal, unit, counts, thing_name, starts_at, ends_at, created_by)
    values (public.my_school(), o, left(btrim(f ->> 'title'), 60), nullif(left(btrim(coalesce(f ->> 'blurb', '')), 300), ''), nullif(f ->> 'cover_path', ''), f ->> 'kind', (f ->> 'goal')::numeric,
            left(coalesce(nullif(btrim(f ->> 'unit'), ''), 'days'), 16), nullif(f ->> 'counts', ''), nullif(lower(btrim(coalesce(f ->> 'thing_name', ''))), ''), nullif(f ->> 'starts_at', '')::timestamptz, nullif(f ->> 'ends_at', '')::timestamptz, auth.uid())
    returning id into id_;
  else
    update challenges set title = left(btrim(f ->> 'title'), 60), blurb = nullif(left(btrim(coalesce(f ->> 'blurb', '')), 300), ''), cover_path = coalesce(nullif(f ->> 'cover_path', ''), cover_path),
      goal = (f ->> 'goal')::numeric, unit = left(coalesce(nullif(btrim(f ->> 'unit'), ''), unit), 16), ends_at = nullif(f ->> 'ends_at', '')::timestamptz
    where id = cid returning id into id_;
  end if;
  return id_;
end $$;

create or replace function public.challenge_hide(cid uuid) returns void language plpgsql security definer set search_path = public as $$
declare c challenges;
begin
  select * into c from challenges where id = cid;
  if not ((c.org_id is not null and public.is_org_officer(c.org_id, auth.uid())) or (c.school_id is not null and c.school_id = public.my_school() and public.is_mod(auth.uid())) or public.is_admin(auth.uid())) then raise exception 'not yours to take down'; end if;
  update challenges set hidden = true where id = cid;
end $$;

-- challenges someone finished, for their profile
create or replace function public.challenges_done(u uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'done_at', m.done_at) order by m.done_at desc), '[]')
  from challenge_members m join challenges c on c.id = m.challenge_id where m.user_id = u and m.done_at is not null and not c.hidden
$$;

revoke all on function public.things_catalog(), public.thing_page(uuid), public.thing_do(uuid, uuid, text, text, double precision, double precision), public.thing_add(text, text, text, boolean),
  public.thing_vote(uuid, boolean), public.thing_save(uuid, boolean), public.thing_hide(uuid), public.challenge_progress(uuid, uuid), public.challenge_check_done(uuid, uuid),
  public.challenges_list(), public.challenge_page(uuid), public.challenge_join(uuid, boolean), public.challenge_log(uuid, numeric, text, text), public.challenge_save(uuid, jsonb),
  public.challenge_hide(uuid), public.challenges_done(uuid) from anon, public;
grant execute on function public.things_catalog(), public.thing_page(uuid), public.thing_do(uuid, uuid, text, text, double precision, double precision), public.thing_add(text, text, text, boolean),
  public.thing_vote(uuid, boolean), public.thing_save(uuid, boolean), public.thing_hide(uuid), public.challenges_list(), public.challenge_page(uuid), public.challenge_join(uuid, boolean),
  public.challenge_log(uuid, numeric, text, text), public.challenge_save(uuid, jsonb), public.challenge_hide(uuid), public.challenges_done(uuid) to authenticated;

-- STARTERS ---------------------------------------------------------------------------------------------------------
-- every school starts with the things already at its places, plus things that need no place
do $$
declare s record;
begin
  perform set_config('rally.bypass', 'on', true);
  insert into public.things (school_id, name, category)
  select distinct on (p.school_id, lower(a.label)) p.school_id, lower(trim(a.label)), public.thing_cat(p.category) from public.place_acts a join public.places p on p.id = a.place_id
  where char_length(trim(a.label)) between 2 and 24
  on conflict (school_id, lower(name)) do nothing;
  for s in select id from public.schools loop
    insert into public.things (school_id, name, category, blurb, anywhere, months, sample_up)
    select s.id, n, c, b, true, m, u from (values
      ('stargazing', 'outdoors', 'find the darkest spot you can and lie down', null::int[], 6),
      ('sunrise', 'outdoors', 'set an alarm, bring something warm', null, 9),
      ('picnic', 'chill', 'a blanket and whatever the dining hall lets you take', array[4,5,6,7,8,9,10], 7),
      ('thrifting', 'chill', 'the best finds are never where you look first', null, 8),
      ('game night', 'chill', 'cards, a board game, too many snacks', null, 6),
      ('bonfire', 'night', 'someone always brings a guitar', array[9,10,11,4,5], 5),
      ('night walk', 'outdoors', 'the campus is different after midnight', null, 4),
      ('cook a big dinner', 'food', 'pick a recipe that''s too ambitious', null, 5),
      ('sledding', 'seasonal', 'a dining tray works if you''re brave', array[12,1,2], 7),
      ('skiing', 'seasonal', 'day trips and night skiing nearby', array[12,1,2,3], 8),
      ('ice skating', 'seasonal', 'rink or pond, rentals usually on site', array[12,1,2], 6),
      ('apple picking', 'seasonal', 'cider donuts are the actual point', array[9,10], 7),
      ('swimming', 'active', 'lake, pool or river (carefully)', array[6,7,8], 4),
      ('road trip', 'outdoors', 'a full tank and a playlist', null, 6),
      ('volunteering', 'culture', 'an afternoon that helps somebody', null, 3)) v(n, c, b, m, u)
    on conflict (school_id, lower(name)) do nothing;
  end loop;
end $$;

-- starter challenges every school has
insert into public.challenges (school_id, title, blurb, kind, goal, unit, counts, thing_name, months, sort)
select null, t, b, k, g, u, cn, th, m, so from (values
  ('get outside every day', 'an hour outside, any way you like. tap once a day you did it.', 'days', 7, 'days', null, null, null::int[], 1),
  ('30 days outside', 'a month of getting outside for an hour. miss a day, keep going.', 'days', 30, 'days', null, null, null, 2),
  ('walk 50 miles', 'log your miles as you go. on campus walking counts.', 'amount', 50, 'miles', null, null, null, 3),
  ('try 10 new things', 'ten different things from the catalog. post a photo of each.', 'count', 10, 'things', 'things', null, null, 4),
  ('5 new places', 'go somewhere new five times and check in.', 'count', 5, 'places', 'places', null, null, 5),
  ('sunrise club', 'watch five sunrises. any five.', 'days', 5, 'sunrises', null, null, null, 6),
  ('phone down', 'an hour a day without your phone. tap when you did it.', 'days', 7, 'days', null, null, null, 7),
  ('ski 3 times', 'three days on the mountain this winter.', 'count', 3, 'times', 'posts', 'skiing', array[12,1,2,3], 8)) v(t, b, k, g, u, cn, th, m, so)
where not exists (select 1 from public.challenges where school_id is null);
