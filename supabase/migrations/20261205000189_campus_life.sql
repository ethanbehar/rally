-- Campus life, seven small things that share one shape (a list for the school, anyone adds, the team can remove):
-- regular spots (opt-in), moment albums, campus goals, shoutouts, traditions, borrow and lend, a first-week quest.

-- ---------- regular spots: you say where you're a regular; you only see others who said the same place ----------
create table if not exists public.regular_spots (
  user_id uuid not null references public.profiles(id) on delete cascade, school_id uuid not null references public.schools(id) on delete cascade,
  place text not null check (length(btrim(place)) between 2 and 60), key text not null, created_at timestamptz not null default now(), primary key (user_id, key));
alter table public.regular_spots enable row level security;
create index if not exists regular_spots_key on public.regular_spots (school_id, key);
create or replace function public.spot_set(place_ text, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare k text := public.name_fold(place_);
begin
  if auth.uid() is null or k = '' then raise exception 'name the place'; end if;
  if not on_ then delete from regular_spots where user_id = auth.uid() and key = k; return; end if;
  if (select count(*) from regular_spots where user_id = auth.uid()) >= 8 then raise exception 'eight spots is the most. drop one first'; end if;
  insert into regular_spots (user_id, school_id, place, key) values (auth.uid(), public.my_school(), btrim(place_), k) on conflict do nothing;
end $$;
/** My spots, each with the other regulars there (friends first). Nobody who hasn't picked that place is ever listed. */
create or replace function public.spots_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('place', s.place, 'key', s.key,
      'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'friend', public.are_friends(auth.uid(), p.id)) order by public.are_friends(auth.uid(), p.id) desc, o.created_at), '[]'::jsonb)
                   from regular_spots o join profiles p on p.id = o.user_id where o.school_id = s.school_id and o.key = s.key and o.user_id <> auth.uid() and p.deleted_at is null)) order by s.created_at), '[]'::jsonb)
    from regular_spots s where s.user_id = auth.uid()
$$;
/** Places other people here are regulars at, most first, to pick from. Counts only: no names until you pick it too. */
create or replace function public.spots_popular() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('place', x.place, 'n', x.n) order by x.n desc), '[]'::jsonb) from (
    select min(place) as place, count(*)::int as n from regular_spots where school_id = public.my_school() group by key having count(*) >= 2 order by count(*) desc limit 12) x
$$;

-- ---------- moments: one shared album for a day everyone had (first snow, move-in, finals week) ----------
create table if not exists public.moments (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 60), blurb text check (blurb is null or length(blurb) <= 200),
  closes_at timestamptz, live boolean not null default true, created_by uuid, created_at timestamptz not null default now());
alter table public.moments enable row level security;
create table if not exists public.moment_photos (
  id uuid primary key default gen_random_uuid(), moment_id uuid not null references public.moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, image_path text not null, caption text check (caption is null or length(caption) <= 140),
  removed boolean not null default false, created_at timestamptz not null default now());
alter table public.moment_photos enable row level security;
create index if not exists moment_photos_moment on public.moment_photos (moment_id, created_at desc);
create or replace function public.moments_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'blurb', m.blurb, 'closes_at', m.closes_at, 'live', m.live, 'created_at', m.created_at,
      'open', m.live and (m.closes_at is null or m.closes_at > now()),
      'n', (select count(*)::int from moment_photos ph where ph.moment_id = m.id and not ph.removed),
      'covers', (select coalesce(jsonb_agg(c.image_path), '[]'::jsonb) from (select image_path from moment_photos ph where ph.moment_id = m.id and not ph.removed order by created_at desc limit 3) c)) order by m.created_at desc), '[]'::jsonb)
    from moments m where m.school_id = public.my_school() and (m.live or public.is_mod())
$$;
create or replace function public.moment_photos_list(m uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', ph.id, 'image_path', ph.image_path, 'caption', ph.caption, 'created_at', ph.created_at, 'user_id', ph.user_id, 'name', split_part(p.full_name, ' ', 1), 'mine', ph.user_id = auth.uid()) order by ph.created_at desc), '[]'::jsonb)
    from moment_photos ph join profiles p on p.id = ph.user_id join moments mo on mo.id = ph.moment_id
   where ph.moment_id = m and not ph.removed and mo.school_id = public.my_school()
$$;
create or replace function public.moment_add(m uuid, path_ text, caption_ text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare mo public.moments; id_ uuid;
begin
  select * into mo from moments where id = m and school_id = public.my_school();
  if mo.id is null or not mo.live or (mo.closes_at is not null and mo.closes_at < now()) then raise exception 'that album is closed'; end if;
  if coalesce(path_, '') = '' then raise exception 'pick a photo'; end if;
  if (select count(*) from moment_photos where moment_id = m and user_id = auth.uid() and not removed) >= 6 then raise exception 'six photos each is the most'; end if;
  insert into moment_photos (moment_id, user_id, image_path, caption) values (m, auth.uid(), path_, nullif(btrim(coalesce(caption_, '')), '')) returning id into id_;
  return id_;
end $$;
create or replace function public.moment_photo_remove(ph uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update moment_photos x set removed = true from moments mo where x.id = ph and mo.id = x.moment_id and (x.user_id = auth.uid() or (public.is_mod() and mo.school_id = public.my_school()));
end $$;
create or replace function public.moment_save(w jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid := nullif(w ->> 'id', '')::uuid;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  if id_ is not null then
    update moments set title = btrim(w ->> 'title'), blurb = nullif(btrim(coalesce(w ->> 'blurb', '')), ''), closes_at = nullif(w ->> 'closes_at', '')::timestamptz, live = coalesce((w ->> 'live')::boolean, live) where id = id_ and school_id = public.my_school();
    return id_;
  end if;
  insert into moments (school_id, title, blurb, closes_at, created_by) values (public.my_school(), btrim(w ->> 'title'), nullif(btrim(coalesce(w ->> 'blurb', '')), ''), nullif(w ->> 'closes_at', '')::timestamptz, auth.uid()) returning id into id_;
  return id_;
end $$;
create or replace function public.moment_delete(m uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  delete from moments where id = m and school_id = public.my_school();
end $$;

-- ---------- campus goals: one number the whole school moves ----------
create table if not exists public.campus_goals (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (length(btrim(title)) between 3 and 80), blurb text check (blurb is null or length(blurb) <= 200),
  kind text not null default 'manual' check (kind in ('visits', 'checkins', 'manual')),   -- visits: "been there" posts naming a place. checkins: checked in at events. manual: the team enters it
  place text, target int not null check (target between 1 and 1000000), manual_count int not null default 0,
  starts_at timestamptz not null default now(), ends_at timestamptz, live boolean not null default true, created_by uuid, created_at timestamptz not null default now());
alter table public.campus_goals enable row level security;
create or replace function public.goal_count(g public.campus_goals) returns int
language sql stable security definer set search_path = public as $$
  select case g.kind
    when 'visits' then (select count(*)::int from visits v where v.school_id = g.school_id and v.created_at >= g.starts_at and (g.ends_at is null or v.created_at <= g.ends_at) and (coalesce(g.place, '') = '' or public.name_fold(v.place) like '%' || public.name_fold(g.place) || '%'))
    when 'checkins' then (select count(*)::int from event_rsvps r join events e on e.id = r.event_id where e.school_id = g.school_id and r.checked_in_at >= g.starts_at and (g.ends_at is null or r.checked_in_at <= g.ends_at))
    else g.manual_count end
$$;
create or replace function public.goals_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'blurb', g.blurb, 'kind', g.kind, 'place', g.place, 'target', g.target, 'count', public.goal_count(g), 'manual_count', g.manual_count,
      'starts_at', g.starts_at, 'ends_at', g.ends_at, 'live', g.live) order by g.created_at desc), '[]'::jsonb)
    from campus_goals g where g.school_id = public.my_school() and ((g.live and (g.ends_at is null or g.ends_at > now() - interval '3 days')) or public.is_mod())
$$;
create or replace function public.goal_save(w jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid := nullif(w ->> 'id', '')::uuid;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  if id_ is not null then
    update campus_goals set title = btrim(w ->> 'title'), blurb = nullif(btrim(coalesce(w ->> 'blurb', '')), ''), kind = coalesce(w ->> 'kind', kind), place = nullif(btrim(coalesce(w ->> 'place', '')), ''),
      target = (w ->> 'target')::int, manual_count = coalesce((w ->> 'manual_count')::int, manual_count), ends_at = nullif(w ->> 'ends_at', '')::timestamptz, live = coalesce((w ->> 'live')::boolean, live)
     where id = id_ and school_id = public.my_school();
    return id_;
  end if;
  insert into campus_goals (school_id, title, blurb, kind, place, target, manual_count, ends_at, created_by)
  values (public.my_school(), btrim(w ->> 'title'), nullif(btrim(coalesce(w ->> 'blurb', '')), ''), coalesce(w ->> 'kind', 'manual'), nullif(btrim(coalesce(w ->> 'place', '')), ''), (w ->> 'target')::int, coalesce((w ->> 'manual_count')::int, 0), nullif(w ->> 'ends_at', '')::timestamptz, auth.uid()) returning id into id_;
  return id_;
end $$;
create or replace function public.goal_delete(g uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  delete from campus_goals where id = g and school_id = public.my_school();
end $$;

-- ---------- shoutouts: a public thank-you ----------
create table if not exists public.shoutouts (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_name text not null check (length(btrim(to_name)) between 2 and 60), to_where text check (to_where is null or length(to_where) <= 60),
  body text not null check (length(btrim(body)) between 4 and 280), removed boolean not null default false, created_at timestamptz not null default now());
alter table public.shoutouts enable row level security;
create table if not exists public.shoutout_hearts (shoutout_id uuid not null references public.shoutouts(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, primary key (shoutout_id, user_id));
alter table public.shoutout_hearts enable row level security;
create or replace function public.shoutouts_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select s.id, s.to_name, s.to_where, s.body, s.created_at, s.from_id, split_part(p.full_name, ' ', 1) as from_name, p.avatar_path as from_path, s.from_id = auth.uid() as mine,
           (select count(*)::int from shoutout_hearts h where h.shoutout_id = s.id) as hearts, exists (select 1 from shoutout_hearts h where h.shoutout_id = s.id and h.user_id = auth.uid()) as hearted
      from shoutouts s join profiles p on p.id = s.from_id where s.school_id = public.my_school() and not s.removed order by s.created_at desc limit 80) x
$$;
create or replace function public.shoutout_post(to_name_ text, to_where_ text, body_ text) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from shoutouts where from_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then raise exception 'five a day is plenty. save some for tomorrow'; end if;
  insert into shoutouts (school_id, from_id, to_name, to_where, body) values (public.my_school(), auth.uid(), btrim(to_name_), nullif(btrim(coalesce(to_where_, '')), ''), btrim(body_)) returning id into id_;
  return id_;
end $$;
create or replace function public.shoutout_heart(s uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from shoutouts where id = s and school_id = public.my_school() and not removed) then raise exception 'that one''s gone'; end if;
  if exists (select 1 from shoutout_hearts where shoutout_id = s and user_id = auth.uid()) then delete from shoutout_hearts where shoutout_id = s and user_id = auth.uid(); return false; end if;
  insert into shoutout_hearts (shoutout_id, user_id) values (s, auth.uid()); return true;
end $$;
create or replace function public.shoutout_remove(s uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update shoutouts set removed = true where id = s and (from_id = auth.uid() or (public.is_mod() and school_id = public.my_school()));
end $$;

-- ---------- traditions: what this school does every year, and whether you've done it ----------
create table if not exists public.traditions (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (length(btrim(title)) between 2 and 80), body text check (body is null or length(body) <= 1200), when_text text check (when_text is null or length(when_text) <= 60),
  position int not null default 0, created_at timestamptz not null default now());
alter table public.traditions enable row level security;
create table if not exists public.tradition_done (tradition_id uuid not null references public.traditions(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, at timestamptz not null default now(), primary key (tradition_id, user_id));
alter table public.tradition_done enable row level security;
create or replace function public.traditions_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'body', t.body, 'when_text', t.when_text, 'position', t.position,
      'done', exists (select 1 from tradition_done d where d.tradition_id = t.id and d.user_id = auth.uid()),
      'people', (select count(*)::int from tradition_done d where d.tradition_id = t.id)) order by t.position, t.created_at), '[]'::jsonb)
    from traditions t where t.school_id = public.my_school()
$$;
create or replace function public.tradition_mark(t uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from traditions where id = t and school_id = public.my_school()) then raise exception 'not found'; end if;
  if on_ then insert into tradition_done (tradition_id, user_id) values (t, auth.uid()) on conflict do nothing;
  else delete from tradition_done where tradition_id = t and user_id = auth.uid(); end if;
end $$;
create or replace function public.tradition_save(w jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid := nullif(w ->> 'id', '')::uuid;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  if id_ is not null then
    update traditions set title = btrim(w ->> 'title'), body = nullif(btrim(coalesce(w ->> 'body', '')), ''), when_text = nullif(btrim(coalesce(w ->> 'when_text', '')), ''), position = coalesce((w ->> 'position')::int, position) where id = id_ and school_id = public.my_school();
    return id_;
  end if;
  insert into traditions (school_id, title, body, when_text, position) values (public.my_school(), btrim(w ->> 'title'), nullif(btrim(coalesce(w ->> 'body', '')), ''), nullif(btrim(coalesce(w ->> 'when_text', '')), ''),
    coalesce((select max(position) + 1 from traditions where school_id = public.my_school()), 0)) returning id into id_;
  return id_;
end $$;
create or replace function public.tradition_delete(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  delete from traditions where id = t and school_id = public.my_school();
end $$;

-- ---------- borrow and lend: free, between students ----------
create table if not exists public.borrows (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, kind text not null check (kind in ('need', 'have')),
  what text not null check (length(btrim(what)) between 2 and 80), note text check (note is null or length(note) <= 200),
  closed boolean not null default false, created_at timestamptz not null default now());
alter table public.borrows enable row level security;
create or replace function public.borrows_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select b.id, b.kind, b.what, b.note, b.created_at, b.user_id, p.full_name, p.avatar_path, b.user_id = auth.uid() as mine, public.are_friends(auth.uid(), b.user_id) as friend
      from borrows b join profiles p on p.id = b.user_id
     where b.school_id = public.my_school() and not b.closed and b.created_at > now() - interval '14 days' and p.deleted_at is null order by b.created_at desc limit 80) x
$$;
create or replace function public.borrow_post(kind_ text, what_ text, note_ text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from borrows where user_id = auth.uid() and not closed) >= 6 then raise exception 'close one of yours first'; end if;
  insert into borrows (school_id, user_id, kind, what, note) values (public.my_school(), auth.uid(), kind_, btrim(what_), nullif(btrim(coalesce(note_, '')), '')) returning id into id_;
  return id_;
end $$;
create or replace function public.borrow_close(b uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update borrows set closed = true where id = b and (user_id = auth.uid() or (public.is_mod() and school_id = public.my_school()));
end $$;

-- ---------- the first-week quest: one of the school's quests, shown to people who just joined ----------
alter table public.quests add column if not exists first_week boolean not null default false;
create or replace function public.quest_first_week(q uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  if on_ then update quests set first_week = false where school_id = public.my_school() and id <> q; end if;
  update quests set first_week = on_ where id = q and school_id = public.my_school();
end $$;
create or replace function public.first_week_quest() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', q.id, 'title', q.title, 'blurb', q.blurb,
           'stops', (select count(*)::int from quest_stops s where s.quest_id = q.id), 'mine', (select count(*)::int from quest_marks m where m.quest_id = q.id and m.user_id = auth.uid()))
    from quests q where q.school_id = public.my_school() and q.first_week and not q.hidden limit 1
$$;

do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('spot_set', 'spots_mine', 'spots_popular', 'moments_list', 'moment_photos_list', 'moment_add', 'moment_photo_remove', 'moment_save', 'moment_delete',
              'goals_list', 'goal_save', 'goal_delete', 'shoutouts_list', 'shoutout_post', 'shoutout_heart', 'shoutout_remove', 'traditions_list', 'tradition_mark', 'tradition_save', 'tradition_delete',
              'borrows_list', 'borrow_post', 'borrow_close', 'quest_first_week', 'first_week_quest') loop
    execute 'revoke execute on function ' || f || ' from anon, public';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
  execute 'revoke execute on function public.goal_count(public.campus_goals) from anon, public, authenticated';
end $$;
