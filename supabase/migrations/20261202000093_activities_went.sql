-- Activities: the things to do at places, as their own list. Save one to your list, then tap "went" when you've
-- done it (no check-in needed). Saves that sit for a while get a gentle "did you make it?" nudge.
-- Places get a community cover: the latest photo a student added when they went, credited to them.
-- Gyms get original illustrated covers and a baseline popularity order; '87 Gymnasium goes (it isn't a gym).

-- '87 Gymnasium isn't a real gym
delete from public.places where name = '''87 Gymnasium';

-- visits can be at a gym too
alter table public.visits drop constraint if exists visits_category_check;
alter table public.visits add constraint visits_category_check check (category in ('food', 'coffee', 'outdoors', 'shops', 'night', 'fitness', 'other'));

-- how popular a place is outside the app (1 = most). In-app activity sorts first; this breaks ties.
alter table public.places add column if not exists rank int;

do $$
declare s uuid;
begin
  select id into s from public.schools where 'rpi.edu' = any (email_domains);
  if s is null then return; end if;
  update public.places p set rank = v.r, image_path = coalesce(p.image_path, 'https://rallyu.app/demo/places/' || v.img)
    from (values ('Mueller Center', 1, 'track.svg'), ('Central Rock Gym', 2, 'climbing.svg'), ('Planet Fitness', 3, 'gym.svg'),
                 ('Crunch Fitness', 4, 'weights.svg'), ('Troy YMCA', 5, 'pool.svg'), ('Focusmaster Fitness', 6, 'boxing.svg'),
                 ('All Troy Athletic Club', 7, 'weights.svg')) as v(name, r, img)
   where p.school_id = s and p.name = v.name;
  -- a few things to do at the gyms, so they show up as activities
  insert into public.place_acts (place_id, label, sample_up)
  select p.id, a.label, a.up from public.places p join (values
      ('Central Rock Gym', 'boulder after class', 9), ('Central Rock Gym', 'learn to belay', 5),
      ('Mueller Center', 'lift with a friend', 7), ('Mueller Center', 'swim laps', 4),
      ('Focusmaster Fitness', 'try a boxing class', 4), ('Troy YMCA', 'pickup basketball', 3),
      ('Planet Fitness', 'late-night lift', 3), ('Crunch Fitness', 'take a spin class', 3)) as a(place, label, up) on a.place = p.name
   where p.school_id = s
  on conflict do nothing;
end $$;

-- a saved bucket item can point at one activity at a place
alter table public.bucket_items add column if not exists act_id uuid references public.place_acts (id) on delete set null;
create index if not exists bucket_items_act on public.bucket_items (act_id);

-- "not yet": hide the nudge for a place for a while
create table if not exists public.went_snooze (
  user_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  until    timestamptz not null,
  primary key (user_id, place_id)
);
alter table public.went_snooze enable row level security;
create policy went_snooze_own on public.went_snooze for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- the community cover: the newest photo someone added when they went (blocked and suspended people left out)
create or replace function public.place_cover(p uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('path', v.image_path, 'by', split_part(pr.full_name, ' ', 1), 'by_id', pr.id, 'at', v.created_at)
    from public.visits v join public.profiles pr on pr.id = v.author_id
   where v.place_id = p and v.image_path is not null and pr.deleted_at is null and pr.suspended_at is null
     and not public.is_blocked_between(auth.uid(), v.author_id)
   order by v.created_at desc limit 1
$$;

-- in-app popularity: real saves, people who went, and votes (the demo starter counts don't count)
create or replace function public.place_pop(p uuid) returns int
language sql stable security definer set search_path = public as $$
  select ((select count(*) from public.place_likes l where l.place_id = p)
        + 2 * (select count(distinct v.author_id) from public.visits v where v.place_id = p)
        + (select count(*) from public.place_act_votes x join public.place_acts a on a.id = x.act_id where a.place_id = p)
        + (select count(*) from public.bucket_items b where b.place_id = p))::int
$$;

-- places, as before, plus the community cover, the popularity order and how they rank
create or replace function public.local_places() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.j order by x.pop desc, x.rank nulls last, x.name), '[]'::jsonb) from (
  select pl.name, pl.rank, public.place_pop(pl.id) as pop, jsonb_build_object(
    'id', pl.id, 'name', pl.name, 'category', pl.category, 'area', pl.area, 'blurb', pl.blurb, 'kind', pl.kind_label, 'tags', pl.tags,
    'image_path', pl.image_path, 'when_text', pl.when_text, 'lat', pl.lat, 'lng', pl.lng, 'rank', pl.rank, 'pop', public.place_pop(pl.id),
    'cover', public.place_cover(pl.id),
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
            from public.place_acts a where a.place_id = pl.id), '[]'::jsonb)) as j
  from public.places pl where pl.school_id = public.my_school() and not pl.hidden) x
$$;

-- every thing to do around your school, most popular first, with whether it's on your list and whether you did it
create or replace function public.activities_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.j order by x.pop desc, x.up desc, x.rank nulls last, x.label), '[]'::jsonb) from (
    select a.label, pl.rank,
           a.sample_up + (select count(*) from public.place_act_votes v where v.act_id = a.id) as up,
           (select count(*) from public.bucket_items b where b.act_id = a.id)
             + 2 * (select count(distinct v.author_id) from public.visits v where v.place_id = pl.id and lower(v.activity) = lower(a.label))
             + (select count(*) from public.place_act_votes v where v.act_id = a.id) as pop,
           jsonb_build_object(
      'id', a.id, 'label', a.label, 'place_id', pl.id, 'place', pl.name, 'area', pl.area, 'kind', pl.kind_label, 'category', pl.category, 'tags', pl.tags,
      'image_path', pl.image_path, 'cover', public.place_cover(pl.id), 'when_text', pl.when_text,
      'up', a.sample_up + (select count(*) from public.place_act_votes v where v.act_id = a.id),
      'voted', exists (select 1 from public.place_act_votes v where v.act_id = a.id and v.user_id = auth.uid()),
      'saves', (select count(*) from public.bucket_items b where b.act_id = a.id),
      'went', (select count(distinct v.author_id) from public.visits v where v.place_id = pl.id and lower(v.activity) = lower(a.label)),
      'saved', exists (select 1 from public.bucket_items b where b.act_id = a.id and b.user_id = auth.uid() and b.done_at is null),
      'done', exists (select 1 from public.bucket_items b where b.act_id = a.id and b.user_id = auth.uid() and b.done_at is not null)
           or exists (select 1 from public.visits v where v.place_id = pl.id and v.author_id = auth.uid() and lower(v.activity) = lower(a.label)),
      'friends', coalesce((select jsonb_agg(f) from (
          select distinct on (v.author_id) p.full_name, p.avatar_path
            from public.visits v join public.profiles p on p.id = v.author_id
           where v.place_id = pl.id and lower(v.activity) = lower(a.label) and v.author_id <> auth.uid() and public.are_friends(auth.uid(), v.author_id)
           order by v.author_id, v.created_at desc limit 3) f), '[]'::jsonb)) as j
      from public.place_acts a join public.places pl on pl.id = a.place_id
     where pl.school_id = public.my_school() and not pl.hidden) x
$$;

-- save an activity to your list (or take it off). Saving also puts the place on your "to go" list.
create or replace function public.save_activity(a uuid, on_ boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select x.id, x.label, p.id as place_id, p.name into r from public.place_acts x join public.places p on p.id = x.place_id
   where x.id = a and p.school_id = public.my_school() and not p.hidden;
  if not found then raise exception 'not found'; end if;
  if on_ then
    insert into public.bucket_items (user_id, label, place_id, act_id) values (auth.uid(), left(r.label || ' at ' || r.name, 60), r.place_id, a)
      on conflict (user_id, label) do update set act_id = excluded.act_id, place_id = excluded.place_id, done_at = null;
    insert into public.place_likes (place_id, user_id) values (r.place_id, auth.uid()) on conflict do nothing;
    delete from public.went_snooze where user_id = auth.uid() and place_id = r.place_id;
  else
    delete from public.bucket_items where user_id = auth.uid() and act_id = a and done_at is null;
  end if;
end $$;

-- "i went": same as checking in, minus the location. Ticks off whatever you had saved there and returns the visit
-- so a photo can be added after.
create or replace function public.place_check_in(p uuid, act text default null, img text default null, cap text default null, la double precision default null, ln double precision default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pl public.places; vid uuid; ok boolean := false; cat text; lb text := nullif(lower(left(btrim(coalesce(act, '')), 24)), '');
begin
  select * into pl from public.places where id = p and school_id = public.my_school();
  if not found then raise exception 'not found'; end if;
  if (select count(*) from public.visits where author_id = auth.uid() and created_at > now() - interval '1 day') >= 12 then raise exception 'that''s a lot of check-ins for one day'; end if;
  if la is not null and ln is not null and pl.lat is not null and pl.lng is not null then
    ok := sqrt(power((la - pl.lat) * 111000, 2) + power((ln - pl.lng) * 82000, 2)) < 600;
  end if;
  cat := case when pl.category in ('food', 'coffee', 'outdoors', 'shops', 'night', 'fitness', 'other') then pl.category else 'other' end;
  insert into public.visits (place, category, caption, image_path, place_id, activity, verified)
    values (pl.name, cat, nullif(left(btrim(coalesce(cap, '')), 200), ''), img, p, lb, ok)
    returning id into vid;
  if lb is not null then
    begin perform public.add_act(p, lb); exception when others then null; end;
  end if;
  -- tick off what you saved here: that activity, and the place itself
  update public.bucket_items b set done_at = now()
   where b.user_id = auth.uid() and b.place_id = p and b.done_at is null
     and (b.act_id is null or (lb is not null and b.act_id in (select id from public.place_acts where place_id = p and lower(label) = lb)));
  delete from public.went_snooze where user_id = auth.uid() and place_id = p;
  return vid;
end $$;

-- add (or swap) the photo on one of your own visits
create or replace function public.set_visit_photo(v uuid, img text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if img is null or char_length(img) > 300 then raise exception 'that photo didn''t upload'; end if;
  update public.visits set image_path = img where id = v and author_id = auth.uid();
  if not found then raise exception 'not found'; end if;
end $$;

-- your "to go" list: places you saved that you haven't been to, plus places where an activity you saved is still open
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
               (array_agg(v.id order by v.created_at desc))[1] as last_visit,
               bool_or(v.verified) as verified
          from public.visits v join public.places pl on pl.id = v.place_id
         where v.author_id = who group by pl.id) b), '[]'::jsonb),
    'want', case when who = auth.uid() then coalesce((select jsonb_agg(w order by w.saved_at desc) from (
        select pl.id, pl.name, pl.area, pl.kind_label as kind, pl.image_path, public.place_cover(pl.id) as cover,
               greatest((select l.created_at from public.place_likes l where l.place_id = pl.id and l.user_id = who),
                        (select max(b.created_at) from public.bucket_items b where b.place_id = pl.id and b.user_id = who and b.done_at is null)) as saved_at,
               coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label)) from public.bucket_items b join public.place_acts a on a.id = b.act_id
                  where b.user_id = who and b.place_id = pl.id and b.done_at is null), '[]'::jsonb) as acts
          from public.places pl
         where not pl.hidden and (
               (exists (select 1 from public.place_likes l where l.place_id = pl.id and l.user_id = who)
                 and not exists (select 1 from public.visits v where v.place_id = pl.id and v.author_id = who))
            or exists (select 1 from public.bucket_items b where b.place_id = pl.id and b.user_id = who and b.done_at is null and b.act_id is not null))) w), '[]'::jsonb) else '[]'::jsonb end,
    'total', (select count(distinct place_id) from public.visits where author_id = who and place_id is not null),
    'semester', (select count(distinct v.place_id) from public.visits v where v.author_id = who and v.place_id is not null and v.created_at >= sem and public.visit_counts(v)),
    'of', (select count(*) from public.places where school_id = (select school_id from public.profiles where id = who) and not hidden));
end $$;

-- "did you make it to …?": things on your list you saved a couple of days ago or more, one place at a time
create or replace function public.went_nudges() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(n order by n.saved_at), '[]'::jsonb) from (
    select pl.id, pl.name, pl.area, pl.image_path, public.place_cover(pl.id) as cover, s.saved_at,
           (select a.label from public.bucket_items b join public.place_acts a on a.id = b.act_id
             where b.user_id = auth.uid() and b.place_id = pl.id and b.done_at is null order by b.created_at limit 1) as act
      from (select place_id, min(at) as saved_at from (
              select l.place_id, l.created_at as at from public.place_likes l where l.user_id = auth.uid()
              union all
              select b.place_id, b.created_at from public.bucket_items b where b.user_id = auth.uid() and b.done_at is null and b.place_id is not null) z
             group by place_id) s
      join public.places pl on pl.id = s.place_id
     where not pl.hidden and s.saved_at < now() - interval '2 days'
       and not exists (select 1 from public.went_snooze w where w.user_id = auth.uid() and w.place_id = pl.id and w.until > now())
       and (exists (select 1 from public.bucket_items b where b.user_id = auth.uid() and b.place_id = pl.id and b.done_at is null)
            or not exists (select 1 from public.visits v where v.place_id = pl.id and v.author_id = auth.uid() and v.created_at > s.saved_at))
     order by s.saved_at limit 3) n
$$;

-- "not yet" (ask again in a week) or "remove" (take it off your list)
create or replace function public.went_later(p uuid, drop_ boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if drop_ then
    delete from public.place_likes where place_id = p and user_id = auth.uid();
    delete from public.bucket_items where place_id = p and user_id = auth.uid() and done_at is null;
    delete from public.went_snooze where place_id = p and user_id = auth.uid();
  else
    insert into public.went_snooze (user_id, place_id, until) values (auth.uid(), p, now() + interval '7 days')
      on conflict (user_id, place_id) do update set until = excluded.until;
  end if;
end $$;

grant execute on function public.place_cover(uuid), public.place_pop(uuid), public.local_places(), public.activities_list(), public.save_activity(uuid, boolean),
  public.place_check_in(uuid, text, text, text, double precision, double precision), public.set_visit_photo(uuid, text), public.passport(uuid),
  public.went_nudges(), public.went_later(uuid, boolean) to authenticated;
