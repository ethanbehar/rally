-- Personal rides. Everyone can pick one of the six rides the banner goose has, for themselves. Their profile picture
-- sits in it on their profile and wherever people are ranked or raced. One plain choice, changeable any time, and
-- nothing else: no levels, nothing to unlock or collect.
--
-- It is saved the same way as a bio or an instagram handle: the person updates their own profile row (the
-- profiles_update_self policy only lets you touch your own), and the check below refuses anything that isn't a ride.
alter table public.profiles add column if not exists ride text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_ride_check' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_ride_check check (ride in ('bike', 'buggy', 'boat', 'plane', 'rocket', 'run'));
  end if;
end $$;

-- everyone who can see a person's card sees their ride (a new column has to go at the end of the view)
create or replace view public.profile_cards with (security_invoker = true) as
  select p.id, p.school_id,
         case when f.hide_name and p.id <> auth.uid() then 'Rally member' else p.full_name end as full_name,
         case when f.hide_photo and p.id <> auth.uid() then null else p.avatar_path end as avatar_path,
         p.class_year,
         case when (p.privacy ->> 'major')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then null else p.major end as major,
         p.pronouns, p.bio,
         case when (p.privacy ->> 'hometown')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then null else p.hometown end as hometown,
         p.verified, p.role,
         case when (p.privacy ->> 'interests')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then '{}'::text[] else p.interests end as interests,
         case when f.hide_photo and p.id <> auth.uid() then null else p.banner_path end as banner_path,
         coalesce((p.privacy ->> 'orgs')::boolean, false) and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) as orgs_hidden,
         p.founding,
         case when f.hide_name and p.id <> auth.uid() then null else p.instagram end as instagram,
         p.grad_student,
         p.ride
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;

-- the places people are ranked or raced carry each person's ride: the passport board, the goose race, the egg hunt's standings
CREATE OR REPLACE FUNCTION public.passport_board()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'ride', p.ride, 'n', r.n, 'rank', r.r) order by r.r, p.full_name)
        from (select * from ranked order by r limit 10) r join public.profiles p on p.id = r.id), '[]'::jsonb),
    'me', (select jsonb_build_object('n', coalesce((select n from ranked where id = auth.uid()), 0), 'rank', (select r from ranked where id = auth.uid()), 'of', (select count(*) from ranked))),
    'clubs', coalesce((select jsonb_agg(c order by c.n desc, c.people desc) from (select * from clubs order by n desc, people desc limit 5) c), '[]'::jsonb))
$function$;

CREATE OR REPLACE FUNCTION public.game_get(g uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('id', x.id, 'kind', x.kind, 'board', x.board, 'turn', x.turn, 'winner', x.winner, 'loser', x.loser, 'draw', x.draw, 'stake', x.stake,
    'finished', x.finished_at is not null, 'started_by', x.started_by, 'moves', x.moves,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'ride', p.ride, 'run', (x.runs ->> p.id::text)::int) order by array_position(x.players, p.id)), '[]'::jsonb)
                  from profiles p where p.id = any (x.players)),
    'going', (select count(*) from plan_people where plan_id = x.plan_id and status = 'in'))
  from chat_games x where x.id = g and public.is_thread_member(x.thread_id)
$function$;

CREATE OR REPLACE FUNCTION public.hunt_standings(h uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare tot int;
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  if not exists (select 1 from egg_hunts where id = h and school_id = public.my_school()) then raise exception 'that hunt isn''t at this school'; end if;
  select count(*) into tot from hunt_eggs where hunt_id = h;
  return coalesce((select jsonb_agg(x.j order by x.n desc, x.last_at, x.user_id) from (
      select c.user_id, c.n, c.last_at, jsonb_build_object('user_id', c.user_id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'ride', p.ride, 'n', c.n, 'last_at', c.last_at,
        'done', tot > 0 and c.n = tot, 'place', public.hunt_place(h, c.user_id), 'winner', (select winner_id from egg_hunts where id = h) = c.user_id) as j
      from hunt_counts(h) c join profiles p on p.id = c.user_id order by c.n desc, c.last_at limit 200) x), '[]'::jsonb);
end $function$;
