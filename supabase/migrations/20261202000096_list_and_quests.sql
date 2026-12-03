-- One list, and quests.
--
-- Your list: everything you want to do that has no date (places, things to do at them, your own ideas). Events with a
-- date go on your calendar instead. Doing something is crossing it off; that also stamps your passport, which is now
-- just the record of where you've been. The list keeps itself fresh: crossed-off things drop away after two weeks,
-- and anything that's sat for two months asks whether you still want it.
--
-- Quests: a themed challenge with a set of stops ("rate every pizza in Troy"). Join, rate each stop, race your
-- friends, and everyone's ratings add up to a ranking.

-- ---------- the list ----------
alter table public.bucket_items add column if not exists kept_at timestamptz;      -- last time you said "still want to"

-- places you'd saved before are on your list now
insert into public.bucket_items (user_id, label, place_id, created_at)
select l.user_id, left(p.name, 60), p.id, l.created_at
  from public.place_likes l join public.places p on p.id = l.place_id
 where not exists (select 1 from public.visits v where v.place_id = p.id and v.author_id = l.user_id)
on conflict (user_id, label) do nothing;

-- saving a place puts it on your list (and still counts toward how popular it is); unsaving takes it off
create or replace function public.like_place(p uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  select name into nm from public.places where id = p and school_id = public.my_school();
  if nm is null then raise exception 'not found'; end if;
  if on_ then
    insert into public.place_likes (place_id, user_id) values (p, auth.uid()) on conflict do nothing;
    insert into public.bucket_items (user_id, label, place_id) values (auth.uid(), left(nm, 60), p)
      on conflict (user_id, label) do update set done_at = null, kept_at = now();
  else
    delete from public.place_likes where place_id = p and user_id = auth.uid();
    delete from public.bucket_items where user_id = auth.uid() and place_id = p and act_id is null and done_at is null;
  end if;
end $$;

-- your list, newest first, with what each thing is and its picture. crossed-off things stay two weeks, then live on your passport
create or replace function public.my_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'label', b.label, 'done_at', b.done_at, 'created_at', b.created_at,
      'kind', case when b.act_id is not null then 'activity' when b.place_id is not null then 'place' else 'own' end,
      'place_id', b.place_id, 'act_id', b.act_id, 'place', p.name, 'area', p.area, 'image_path', p.image_path,
      'cover', case when p.id is not null then public.place_cover(p.id) end,
      'stale', b.done_at is null and coalesce(b.kept_at, b.created_at) < now() - interval '60 days',
      'friends', case when p.id is null then 0 else (select count(distinct v.author_id) from public.visits v where v.place_id = p.id and public.are_friends(auth.uid(), v.author_id)) end
    ) order by (b.done_at is not null), coalesce(b.done_at, b.created_at) desc), '[]'::jsonb)
  from public.bucket_items b left join public.places p on p.id = b.place_id
  where b.user_id = auth.uid() and (b.done_at is null or b.done_at > now() - interval '14 days')
$$;

-- cross something off (or put it back). a place or activity also stamps your passport; returns that visit so a photo can follow
create or replace function public.list_cross(i uuid, on_ boolean default true) returns uuid
language plpgsql security definer set search_path = public as $$
declare b public.bucket_items; lb text; vid uuid;
begin
  select * into b from public.bucket_items where id = i and user_id = auth.uid();
  if not found then raise exception 'not found'; end if;
  if not on_ then update public.bucket_items set done_at = null where id = i; return null; end if;
  if b.place_id is not null and exists (select 1 from public.places where id = b.place_id and school_id = public.my_school()) then
    select label into lb from public.place_acts where id = b.act_id;
    vid := public.place_check_in(b.place_id, lb);           -- ticks this item (and the place) off too
  end if;
  update public.bucket_items set done_at = coalesce(done_at, now()) where id = i;
  return vid;
end $$;

-- "still want to?" yes: it stops asking for another two months
create or replace function public.list_keep(i uuid) returns void
language sql security definer set search_path = public as $$
  update public.bucket_items set kept_at = now() where id = i and user_id = auth.uid();
$$;

-- typing your own: things already on Rally that match, so it can be the real thing instead of just text
create or replace function public.list_match(q text) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select lower(btrim(q)) as s),
  words as (select w from t, unnest(string_to_array(t.s, ' ')) w where char_length(w) >= 3 and w not in ('the', 'and', 'with', 'get', 'try', 'some', 'for', 'go', 'eat'))
  select coalesce(jsonb_agg(x order by x.score desc), '[]'::jsonb) from (
    select * from (
      select 'activity' as kind, a.id, p.id as place_id, a.label || ' at ' || p.name as label, p.name as place, p.image_path,
             (select count(*) from words where lower(a.label || ' ' || p.name || ' ' || coalesce(p.kind_label, '')) like '%' || w || '%') as score
        from public.place_acts a join public.places p on p.id = a.place_id
       where p.school_id = public.my_school() and not p.hidden
      union all
      select 'place', null, p.id, p.name, p.name, p.image_path,
             (select count(*) from words where lower(p.name || ' ' || coalesce(p.kind_label, '') || ' ' || coalesce(p.blurb, '') || ' ' || array_to_string(p.tags, ' ')) like '%' || w || '%') + 0.5
        from public.places p where p.school_id = public.my_school() and not p.hidden
    ) y where y.score >= 1 order by y.score desc limit 4) x
$$;

-- an idea of your own that others might like: sent to the team, who can add it for everyone
create table if not exists public.idea_suggestions (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid references public.schools (id) on delete cascade default public.my_school(),
  user_id    uuid references public.profiles (id) on delete cascade default auth.uid(),
  label      text not null check (char_length(label) between 3 and 60),
  status     text not null default 'new' check (status in ('new', 'added', 'passed')),
  created_at timestamptz not null default now()
);
alter table public.idea_suggestions enable row level security;
drop policy if exists ideas_insert on public.idea_suggestions;
drop policy if exists ideas_admin on public.idea_suggestions;
create policy ideas_insert on public.idea_suggestions for insert to authenticated with check (user_id = auth.uid());
create policy ideas_admin on public.idea_suggestions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create unique index if not exists idea_suggestions_once on public.idea_suggestions (user_id, lower(label));

-- ---------- quests ----------
create table if not exists public.quests (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id) on delete cascade,
  slug       text not null,
  title      text not null check (char_length(title) between 3 and 60),
  blurb      text check (char_length(blurb) <= 240),
  cover_path text,
  verb       text not null default 'rate' check (verb in ('rate', 'visit')),   -- rate each stop 1-10, or just get to each one
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz,
  hidden     boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, slug)
);
create table if not exists public.quest_stops (
  quest_id uuid not null references public.quests (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  sort     int not null default 0,
  primary key (quest_id, place_id)
);
create table if not exists public.quest_members (
  quest_id  uuid not null references public.quests (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  joined_at timestamptz not null default now(),
  primary key (quest_id, user_id)
);
create table if not exists public.quest_marks (
  quest_id   uuid not null references public.quests (id) on delete cascade,
  place_id   uuid not null references public.places (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  score      smallint check (score between 1 and 10),
  note       text check (char_length(note) <= 140),
  created_at timestamptz not null default now(),
  primary key (quest_id, place_id, user_id)
);
do $$
declare t text;
begin
  foreach t in array array['quests', 'quest_stops', 'quest_members', 'quest_marks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin', t);
  end loop;
end $$;

-- the quests on now at your school, with how far you've got
create or replace function public.quests_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'slug', q.slug, 'title', q.title, 'blurb', q.blurb, 'cover_path', q.cover_path, 'verb', q.verb, 'ends_at', q.ends_at,
      'stops', (select count(*) from public.quest_stops s where s.quest_id = q.id),
      'mine', (select count(*) from public.quest_marks m where m.quest_id = q.id and m.user_id = auth.uid()),
      'joined', exists (select 1 from public.quest_members m where m.quest_id = q.id and m.user_id = auth.uid()),
      'people', (select count(*) from public.quest_members m where m.quest_id = q.id),
      'friends', (select count(*) from public.quest_members m where m.quest_id = q.id and public.are_friends(auth.uid(), m.user_id))
    ) order by q.starts_at desc), '[]'::jsonb)
  from public.quests q
  where q.school_id = public.my_school() and not q.hidden and q.starts_at <= now() and (q.ends_at is null or q.ends_at > now() - interval '3 days')
$$;

-- one quest: its stops (your score, everyone's average), the ranking so far, and who's furthest along
create or replace function public.quest_detail(qid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with q as (select * from public.quests where id = qid and school_id = public.my_school() and not hidden),
  st as (
    select p.id, p.name, p.area, p.image_path, public.place_cover(p.id) as cover, s.sort,
           (select m.score from public.quest_marks m where m.quest_id = qid and m.place_id = p.id and m.user_id = auth.uid()) as my_score,
           exists (select 1 from public.quest_marks m where m.quest_id = qid and m.place_id = p.id and m.user_id = auth.uid()) as done,
           (select round(avg(m.score)::numeric, 1) from public.quest_marks m where m.quest_id = qid and m.place_id = p.id and m.score is not null) as avg,
           (select count(*) from public.quest_marks m where m.quest_id = qid and m.place_id = p.id) as n,
           coalesce((select jsonb_agg(jsonb_build_object('name', split_part(pr.full_name, ' ', 1), 'score', m.score, 'note', m.note) order by m.created_at desc)
              from public.quest_marks m join public.profiles pr on pr.id = m.user_id
             where m.quest_id = qid and m.place_id = p.id and m.user_id <> auth.uid() and public.are_friends(auth.uid(), m.user_id)), '[]'::jsonb) as friends
      from public.quest_stops s join public.places p on p.id = s.place_id
     where s.quest_id = qid),
  board as (
    select m.user_id, count(*) as n, max(m.created_at) as last
      from public.quest_marks m join public.profiles pr on pr.id = m.user_id
     where m.quest_id = qid and pr.deleted_at is null and pr.suspended_at is null
     group by m.user_id)
  select case when not exists (select 1 from q) then null else jsonb_build_object(
    'quest', (select to_jsonb(q) - 'school_id' - 'hidden' from q),
    'joined', exists (select 1 from public.quest_members m where m.quest_id = qid and m.user_id = auth.uid()),
    'people', (select count(*) from public.quest_members m where m.quest_id = qid),
    'stops', coalesce((select jsonb_agg(to_jsonb(st) order by st.sort, st.name) from st), '[]'::jsonb),
    'ranking', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'avg', st.avg, 'n', st.n) order by st.avg desc nulls last, st.n desc) from st where st.n > 0), '[]'::jsonb),
    'board', coalesce((select jsonb_agg(jsonb_build_object('id', b.user_id, 'full_name', pr.full_name, 'avatar_path', pr.avatar_path, 'n', b.n,
                 'friend', public.are_friends(auth.uid(), b.user_id), 'me', b.user_id = auth.uid()) order by b.n desc, b.last)
              from (select * from board order by n desc, last limit 12) b join public.profiles pr on pr.id = b.user_id), '[]'::jsonb),
    'me', (select count(*) from public.quest_marks m where m.quest_id = qid and m.user_id = auth.uid())
  ) end
$$;

create or replace function public.join_quest(qid uuid, on_ boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.quests where id = qid and school_id = public.my_school() and not hidden) then raise exception 'not found'; end if;
  if on_ then insert into public.quest_members (quest_id, user_id) values (qid, auth.uid()) on conflict do nothing;
  else delete from public.quest_members where quest_id = qid and user_id = auth.uid(); end if;
end $$;

-- you got to a stop: rate it (on a rating quest), and it's crossed off your list and stamped on your passport
create or replace function public.quest_mark(qid uuid, p uuid, score_ int default null, note_ text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare q public.quests; vid uuid; first boolean;
begin
  select * into q from public.quests where id = qid and school_id = public.my_school() and not hidden;
  if not found or not exists (select 1 from public.quest_stops where quest_id = qid and place_id = p) then raise exception 'not found'; end if;
  if q.ends_at is not null and q.ends_at < now() then raise exception 'this quest is over'; end if;
  if q.verb = 'rate' and (score_ is null or score_ not between 1 and 10) then raise exception 'pick a score from 1 to 10'; end if;
  first := not exists (select 1 from public.quest_marks where quest_id = qid and place_id = p and user_id = auth.uid());
  insert into public.quest_members (quest_id, user_id) values (qid, auth.uid()) on conflict do nothing;
  insert into public.quest_marks (quest_id, place_id, user_id, score, note) values (qid, p, auth.uid(), score_, nullif(left(btrim(coalesce(note_, '')), 140), ''))
    on conflict (quest_id, place_id, user_id) do update set score = excluded.score, note = excluded.note;
  if first then vid := public.place_check_in(p, null); end if;   -- the stamp, the first time only
  return vid;
end $$;

grant execute on function public.like_place(uuid, boolean), public.my_list(), public.list_cross(uuid, boolean), public.list_keep(uuid), public.list_match(text),
  public.quests_list(), public.quest_detail(uuid), public.join_quest(uuid, boolean), public.quest_mark(uuid, uuid, int, text) to authenticated;

-- ---------- the first quest: every pizza in Troy ----------
do $$
declare s uuid; qid uuid; r record; pid uuid; k int := 0; d uuid[];
begin
  select id into s from public.schools where 'rpi.edu' = any (email_domains);
  if s is null then return; end if;
  for r in select * from (values
      ('Big Apple Pizzeria', '108 14th St', 'right by campus, open late'),
      ('I Love Pizza of Troy', '125 4th St', 'downtown slices'),
      ('Gino''s Pizzeria', '123 4th St', 'pizza and fried chicken downtown'),
      ('Donna''s Pizza', '217 Broadway', 'downtown, by the river'),
      ('Amante Pizza', '2304 15th St', 'up 15th st past campus')
    ) as v(name, area, blurb) loop
    if not exists (select 1 from public.places where school_id = s and lower(name) = lower(r.name)) then
      insert into public.places (school_id, name, category, area, blurb, kind_label, tags, image_path)
      values (s, r.name, 'food', r.area, r.blurb, 'pizza', array['food', 'pizza'], 'https://rallyu.app/demo/places/pizza.svg');
    end if;
  end loop;
  update public.places set tags = array(select distinct unnest(tags || array['pizza'])) where school_id = s and name in ('DeFazio''s Pizzeria', 'I Love NY Pizza');

  insert into public.quests (school_id, slug, title, blurb, cover_path, verb, starts_at, ends_at)
  values (s, 'troy-pizza', 'every pizza in Troy', 'get a slice at each spot, score it out of 10, and together we settle who makes the best pizza in Troy.',
          'https://rallyu.app/demo/places/pizza.svg', 'rate', now() - interval '1 day', date_trunc('day', now()) + interval '30 days')
  on conflict (school_id, slug) do nothing returning id into qid;
  if qid is null then return; end if;
  for r in select id, name from public.places where school_id = s and name in ('Big Apple Pizzeria', 'DeFazio''s Pizzeria', 'I Love Pizza of Troy', 'I Love NY Pizza', 'Gino''s Pizzeria', 'Donna''s Pizza', 'Amante Pizza')
           order by case name when 'Big Apple Pizzeria' then 1 when 'DeFazio''s Pizzeria' then 2 when 'I Love Pizza of Troy' then 3 when 'Gino''s Pizzeria' then 4 when 'Donna''s Pizza' then 5 when 'I Love NY Pizza' then 6 else 7 end loop
    k := k + 1;
    insert into public.quest_stops (quest_id, place_id, sort) values (qid, r.id, k) on conflict do nothing;
  end loop;

  -- a few sample scores from the demo accounts so the ranking isn't empty (they go with the demo data)
  select array_agg(id order by school_email) into d from public.profiles where school_email like 'demo.%' and school_id = s;
  if d is null or array_length(d, 1) < 4 then return; end if;
  insert into public.quest_members (quest_id, user_id) select qid, unnest(d[1:4]) on conflict do nothing;
  insert into public.quest_marks (quest_id, place_id, user_id, score, note)
  select qid, p.id, d[v.k], v.score, v.note from (values
      (1, 'DeFazio''s Pizzeria', 9, 'the crust. that''s it, that''s the review'), (2, 'DeFazio''s Pizzeria', 8, null), (3, 'DeFazio''s Pizzeria', 9, null),
      (1, 'Big Apple Pizzeria', 7, 'best at 1am'), (2, 'Big Apple Pizzeria', 6, null), (4, 'Big Apple Pizzeria', 7, null),
      (1, 'I Love Pizza of Troy', 7, null), (3, 'I Love Pizza of Troy', 8, 'huge slices'),
      (2, 'Gino''s Pizzeria', 6, null), (4, 'Amante Pizza', 7, null)) as v(k, place, score, note)
    join public.places p on p.school_id = s and p.name = v.place
  on conflict do nothing;
end $$;
