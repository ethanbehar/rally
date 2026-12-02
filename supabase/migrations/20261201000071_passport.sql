-- The passport: every place you check in to goes on your own list, next to the places you want to go.
-- Places show which friends went and what they did; campus leaderboards count spots visited this semester.
-- (Replaces the separate town community: places now live inside your school's side of Rally.)

-- the semester we're in: spring from Jan 1, summer from May 15, fall from Aug 15
create or replace function public.semester_start(t timestamptz default now()) returns timestamptz
language sql immutable as $$
  select case when extract(month from t) >= 8 and (extract(month from t) > 8 or extract(day from t) >= 15) then make_timestamptz(extract(year from t)::int, 8, 15, 0, 0, 0)
              when extract(month from t) > 5 or (extract(month from t) = 5 and extract(day from t) >= 15) then make_timestamptz(extract(year from t)::int, 5, 15, 0, 0, 0)
              else make_timestamptz(extract(year from t)::int, 1, 1, 0, 0, 0) end
$$;

-- a visit counts toward leaderboards when its location was checked, or the place has no pin to check against
create or replace function public.visit_counts(v public.visits) returns boolean
language sql stable as $$
  select v.verified or not exists (select 1 from public.places p where p.id = v.place_id and p.lat is not null)
$$;

-- places, as before, plus your own passport state and your friends who went
create or replace function public.local_places() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pl.id, 'name', pl.name, 'category', pl.category, 'area', pl.area, 'blurb', pl.blurb, 'kind', pl.kind_label, 'tags', pl.tags,
    'image_path', pl.image_path, 'when_text', pl.when_text, 'lat', pl.lat, 'lng', pl.lng,
    'likes', (select count(*) from public.place_likes l where l.place_id = pl.id),
    'liked', exists (select 1 from public.place_likes l where l.place_id = pl.id and l.user_id = auth.uid()),
    'went', (select count(distinct v.author_id) from public.visits v where v.place_id = pl.id),
    'been', (select count(*) from public.visits v where v.place_id = pl.id and v.author_id = auth.uid()),
    'friends', coalesce((select jsonb_agg(f order by f.at desc) from (
        select distinct on (v.author_id) v.author_id as id, p.full_name, p.avatar_path, v.activity, v.created_at as at
          from public.visits v join public.profiles p on p.id = v.author_id
         where v.place_id = pl.id and v.author_id <> auth.uid() and public.are_friends(auth.uid(), v.author_id)
         order by v.author_id, v.created_at desc) f), '[]'::jsonb),
    'acts', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label,
                'up', a.sample_up + (select count(*) from public.place_act_votes v where v.act_id = a.id),
                'mine', exists (select 1 from public.place_act_votes v where v.act_id = a.id and v.user_id = auth.uid()))
              order by a.sample_up + (select count(*) from public.place_act_votes v where v.act_id = a.id) desc)
            from public.place_acts a where a.place_id = pl.id), '[]'::jsonb)
  ) order by pl.name), '[]'::jsonb)
  from public.places pl where pl.school_id = public.my_school() and not pl.hidden
$$;

-- someone's passport: where they've been (with what they did and their photos) and where they want to go.
-- Your own, or a friend's.
create or replace function public.passport(uid uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare who uuid := coalesce(uid, auth.uid()); sem timestamptz := public.semester_start();
begin
  if who <> auth.uid() and not public.are_friends(auth.uid(), who) then raise exception 'only friends can see each other''s passport'; end if;
  return jsonb_build_object(
    'been', coalesce((select jsonb_agg(b order by b.last_at desc) from (
        select pl.id, pl.name, pl.area, pl.kind_label as kind, pl.image_path as place_image, count(*) as visits, max(v.created_at) as last_at, min(v.created_at) as first_at,
               (array_agg(v.activity order by v.created_at desc) filter (where v.activity is not null))[1] as activity,
               (array_agg(v.image_path order by v.created_at desc) filter (where v.image_path is not null))[1] as photo,
               (array_agg(v.caption order by v.created_at desc) filter (where v.caption is not null))[1] as caption,
               bool_or(v.verified) as verified
          from public.visits v join public.places pl on pl.id = v.place_id
         where v.author_id = who group by pl.id) b), '[]'::jsonb),
    'want', case when who = auth.uid() then coalesce((select jsonb_agg(jsonb_build_object('id', pl.id, 'name', pl.name, 'area', pl.area, 'kind', pl.kind_label, 'image_path', pl.image_path) order by l.created_at desc)
        from public.place_likes l join public.places pl on pl.id = l.place_id
       where l.user_id = who and not pl.hidden and not exists (select 1 from public.visits v where v.place_id = pl.id and v.author_id = who)), '[]'::jsonb) else '[]'::jsonb end,
    'total', (select count(distinct place_id) from public.visits where author_id = who and place_id is not null),
    'semester', (select count(distinct v.place_id) from public.visits v where v.author_id = who and v.place_id is not null and v.created_at >= sem and public.visit_counts(v)),
    'of', (select count(*) from public.places where school_id = (select school_id from public.profiles where id = who) and not hidden));
end $$;

-- this semester's explorers at your school, and the clubs whose members have been to the most spots
create or replace function public.passport_board() returns jsonb
language sql stable security definer set search_path = public as $$
  with sem as (select public.semester_start() as s),
  counts as (
    select v.author_id as id, count(distinct v.place_id) as n
      from public.visits v join public.profiles p on p.id = v.author_id, sem
     where v.place_id is not null and v.created_at >= sem.s and public.visit_counts(v)
       and p.school_id = public.my_school() and p.deleted_at is null and p.suspended_at is null
       and coalesce((p.privacy ->> 'board_hidden')::boolean, false) = false
       and not exists (select 1 from public.profile_flags f where f.user_id = p.id and f.hide_name)
     group by v.author_id),
  ranked as (select id, n, rank() over (order by n desc) as r from counts),
  clubs as (
    select o.id, o.name, o.logo_path, o.color, count(distinct v.place_id) as n, count(distinct v.author_id) as people
      from public.orgs o join public.org_members m on m.org_id = o.id and m.status = 'active'
      join public.visits v on v.author_id = m.user_id and v.place_id is not null, sem
     where o.school_id = public.my_school() and o.status = 'active' and o.listed and coalesce(o.slug, '') not like 'demo-%'
       and v.created_at >= sem.s and public.visit_counts(v)
     group by o.id having count(distinct v.author_id) >= 2)
  select jsonb_build_object(
    'since', (select s from sem),
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'n', r.n, 'rank', r.r) order by r.r, p.full_name)
        from (select * from ranked order by r limit 10) r join public.profiles p on p.id = r.id), '[]'::jsonb),
    'me', (select jsonb_build_object('n', coalesce((select n from ranked where id = auth.uid()), 0), 'rank', (select r from ranked where id = auth.uid()), 'of', (select count(*) from ranked))),
    'clubs', coalesce((select jsonb_agg(c order by c.n desc, c.people desc) from (select * from clubs order by n desc, people desc limit 5) c), '[]'::jsonb))
$$;

grant execute on function public.passport(uuid), public.passport_board(), public.semester_start(timestamptz) to authenticated;
