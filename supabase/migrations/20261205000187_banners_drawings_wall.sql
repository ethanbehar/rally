-- Three things that share one idea (the top of home belongs to the school):
--   1. a school's own banner photos, which goose rides along them, and replaceable built-in graphics
--   2. drawing weeks: a prompt ("draw your best pumpkin"), everyone's drawings placed in a scene that becomes the banner
--   3. the wall: one small mark per person, left when they join
-- A drawing is kept as its strokes (colour, width, points), not a picture: small, sharp at any size, nothing to upload.

-- ---------- 1. banners, goose, graphics ----------
create table if not exists public.school_banners (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  image_path text not null, credit text, position int not null default 0, active boolean not null default true,
  created_by uuid, created_at timestamptz not null default now());
alter table public.school_banners enable row level security;
alter table public.schools add column if not exists goose_ride text check (goose_ride in ('bike', 'buggy', 'boat', 'plane', 'rocket', 'run', 'none'));
create table if not exists public.app_art (key text primary key check (length(key) between 1 and 40), image_path text not null, updated_at timestamptz not null default now(), updated_by uuid);
alter table public.app_art enable row level security;

-- ---------- 2 and 3. drawing weeks, drawings, votes ----------
create table if not exists public.draw_weeks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,   -- null: every school
  prompt text not null check (length(btrim(prompt)) between 3 and 80), blurb text check (blurb is null or length(blurb) <= 200),
  scene text not null default 'meadow' check (scene in ('pumpkins', 'snow', 'hearts', 'flowers', 'meadow', 'night')),
  opens_at timestamptz not null, closes_at timestamptz not null, banner_from timestamptz not null, banner_until timestamptz not null,
  live boolean not null default true, created_by uuid, created_at timestamptz not null default now(),
  check (closes_at > opens_at and banner_until > banner_from));
alter table public.draw_weeks enable row level security;
create table if not exists public.drawings (
  id uuid primary key default gen_random_uuid(),
  week_id uuid references public.draw_weeks(id) on delete cascade,   -- null: the wall
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('draw', 'sticker')), strokes jsonb, sticker text check (sticker is null or length(sticker) <= 20),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'removed')),
  reviewed_by uuid, created_at timestamptz not null default now());
alter table public.drawings enable row level security;
create unique index if not exists drawings_one_week on public.drawings (week_id, user_id) where week_id is not null;
create unique index if not exists drawings_one_wall on public.drawings (user_id) where week_id is null;
create index if not exists drawings_school_status on public.drawings (school_id, status);
create table if not exists public.drawing_votes (
  drawing_id uuid not null references public.drawings(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (drawing_id, user_id));
alter table public.drawing_votes enable row level security;

/** What the top of home needs for my school: its photos, its goose, replaced graphics, and the drawing week if one is on. */
create or replace function public.home_look() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'banners', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'path', b.image_path, 'credit', b.credit) order by b.position, b.created_at), '[]'::jsonb) from school_banners b where b.school_id = public.my_school() and b.active),
    'ride', (select goose_ride from schools where id = public.my_school()),
    'art', (select coalesce(jsonb_object_agg(a.key, a.image_path), '{}'::jsonb) from app_art a),
    'week', (select to_jsonb(w) from (
       select dw.id, dw.prompt, dw.blurb, dw.scene, dw.opens_at, dw.closes_at, dw.banner_from, dw.banner_until,
              (now() between dw.opens_at and dw.closes_at) as open, (now() between dw.banner_from and dw.banner_until) as showing,
              (select count(*)::int from drawings d where d.week_id = dw.id and d.school_id = public.my_school() and d.status = 'approved') as n,
              (select d.status from drawings d where d.week_id = dw.id and d.user_id = auth.uid()) as mine
         from draw_weeks dw
        where dw.live and (dw.school_id is null or dw.school_id = public.my_school())
          and now() between least(dw.opens_at, dw.banner_from) and greatest(dw.closes_at, dw.banner_until)
        order by dw.opens_at desc limit 1) w),
    'wall', (select d.status from drawings d where d.week_id is null and d.user_id = auth.uid()),
    'wall_n', (select count(*)::int from drawings d where d.week_id is null and d.school_id = public.my_school() and d.status = 'approved'),
    -- a head-count milestone the school reached in the last few days: home marks it once with the fireworks
    'party', (select jsonb_build_object('key', m.key, 'goal', m.goal, 'reached_at', st.reached_at)
                from school_milestone_state st join school_milestones m on m.key = st.key
               where st.school_id = public.my_school() and m.kind = 'members' and m.goal >= 50 and st.reached_at > now() - interval '5 days'
               order by st.reached_at desc limit 1))
$$;

/** The drawings in a week's scene, or on the wall (week_ null), for my school. Mine is included even while it waits. */
create or replace function public.draw_field(week_ uuid default null, lim int default 120) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.ord), '[]'::jsonb) from (
    select d.id, d.kind, d.strokes, d.sticker, d.color, d.status, d.user_id,
           split_part(p.full_name, ' ', 1) || case when position(' ' in btrim(p.full_name)) > 0 then ' ' || left(split_part(btrim(p.full_name), ' ', 2), 1) || '.' else '' end as name,
           p.avatar_path, coalesce(p.founding, false) as founding,
           (select count(*)::int from drawing_votes v where v.drawing_id = d.id) as votes,
           exists (select 1 from drawing_votes v where v.drawing_id = d.id and v.user_id = auth.uid()) as voted,
           public.are_friends(auth.uid(), d.user_id) as friend, d.user_id = auth.uid() as mine,
           row_number() over (order by case when week_ is null then (case when coalesce(p.founding, false) then 0 else 1 end) else 0 end,
                                       case when week_ is null then 0 else -(select count(*) from drawing_votes v where v.drawing_id = d.id) end, d.created_at) as ord
      from drawings d join profiles p on p.id = d.user_id
     where d.school_id = public.my_school() and d.week_id is not distinct from week_ and p.deleted_at is null
       and (d.status = 'approved' or (d.user_id = auth.uid() and d.status = 'pending'))
     order by ord limit greatest(1, least(coalesce(lim, 120), 300))) x
$$;

/** Hand in a drawing or a sticker: for a week while it's open, or for the wall (week_ null). One each; doing it again replaces it. */
create or replace function public.drawing_submit(week_ uuid, kind_ text, strokes_ jsonb default null, sticker_ text default null, color_ text default null) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s uuid := public.my_school(); w public.draw_weeks; st text;
begin
  if me is null or s is null then raise exception 'sign in first'; end if;
  if week_ is not null then
    select * into w from draw_weeks where id = week_;
    if w.id is null or not w.live or (w.school_id is not null and w.school_id <> s) then raise exception 'that drawing week isn''t on'; end if;
    if now() < w.opens_at or now() > w.closes_at then raise exception 'drawing is closed for this one'; end if;
  end if;
  if kind_ = 'draw' then
    if strokes_ is null or jsonb_typeof(strokes_) <> 'array' or jsonb_array_length(strokes_) = 0 then raise exception 'draw something first'; end if;
    if jsonb_array_length(strokes_) > 400 or length(strokes_::text) > 60000 then raise exception 'that drawing is too detailed. try fewer strokes'; end if;
    st := 'pending';   -- a person looks at every drawing before others see it
  elsif kind_ = 'sticker' then
    if coalesce(sticker_, '') = '' then raise exception 'pick one'; end if;
    strokes_ := null; st := 'approved';   -- ready-made shapes need no check
  else raise exception 'unknown kind'; end if;
  delete from drawings where user_id = me and week_id is not distinct from week_;
  insert into drawings (week_id, school_id, user_id, kind, strokes, sticker, color, status) values (week_, s, me, kind_, strokes_, sticker_, color_, st);
  return st;
end $$;

create or replace function public.drawing_mine_remove(week_ uuid default null) returns void
language sql security definer set search_path = public as $$
  delete from drawings where user_id = auth.uid() and week_id is not distinct from week_
$$;

/** A vote for someone else's drawing; again takes it back. Returns whether it's now on. */
create or replace function public.drawing_vote(d uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.drawings;
begin
  select * into r from drawings where id = d;
  if me is null or r.id is null or r.status <> 'approved' or r.school_id <> public.my_school() then raise exception 'that drawing isn''t here'; end if;
  if r.user_id = me then raise exception 'you can''t vote for your own'; end if;
  if exists (select 1 from drawing_votes where drawing_id = d and user_id = me) then delete from drawing_votes where drawing_id = d and user_id = me; return false; end if;
  insert into drawing_votes (drawing_id, user_id) values (d, me);
  return true;
end $$;

-- ---------- the team's side ----------
create or replace function public.drawings_pending() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'strokes', d.strokes, 'sticker', d.sticker, 'color', d.color,
      'name', p.full_name, 'user_id', d.user_id, 'created_at', d.created_at, 'where', coalesce(w.prompt, 'the wall')) order by d.created_at), '[]'::jsonb)
    from drawings d join profiles p on p.id = d.user_id left join draw_weeks w on w.id = d.week_id
    where d.status = 'pending' and d.school_id = public.my_school()) end
$$;
/** Put a drawing up, or take one down (also works on one already up). The person is told either way. */
create or replace function public.drawing_review(d uuid, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.drawings;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  select * into r from drawings where id = d;
  if r.id is null or r.school_id <> public.my_school() then raise exception 'that drawing isn''t at this school'; end if;
  update drawings set status = case when ok then 'approved' else 'removed' end, reviewed_by = auth.uid() where id = d;
  if ok and r.status = 'pending' then
    perform public.notify(r.user_id, 'org_approved', 'your drawing is up', case when r.week_id is null then '/wall' else '/draw?week=' || r.week_id end, 'everyone at your school can see it now');
  elsif not ok then
    perform public.notify(r.user_id, 'org_approved', 'your drawing was taken down', case when r.week_id is null then '/wall' else '/draw?week=' || r.week_id end, 'it didn''t fit the rules. you can make another');
  end if;
end $$;

create or replace function public.draw_weeks_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then (select coalesce(jsonb_agg(to_jsonb(x) order by x.opens_at desc), '[]'::jsonb) from (
    select w.*, (select count(*)::int from drawings d where d.week_id = w.id and d.school_id = public.my_school() and d.status = 'approved') as n
      from draw_weeks w where w.school_id is null or w.school_id = public.my_school() order by w.opens_at desc limit 40) x) end
$$;
/** Make or change a drawing week: its prompt, scene and all four times. Only rally's own team can make one for every school. */
create or replace function public.draw_week_save(w jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid := nullif(w ->> 'id', '')::uuid; every boolean := coalesce((w ->> 'every')::boolean, false); s uuid := public.my_school(); cur public.draw_weeks;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  if every and not public.is_admin() then raise exception 'only rally''s team can run one at every school'; end if;
  if id_ is not null then
    select * into cur from draw_weeks where id = id_;
    if cur.id is null or (cur.school_id is null and not public.is_admin()) or (cur.school_id is not null and cur.school_id <> s) then raise exception 'that one isn''t yours to change'; end if;
    update draw_weeks set prompt = btrim(w ->> 'prompt'), blurb = nullif(btrim(coalesce(w ->> 'blurb', '')), ''), scene = coalesce(w ->> 'scene', scene),
      opens_at = (w ->> 'opens_at')::timestamptz, closes_at = (w ->> 'closes_at')::timestamptz, banner_from = (w ->> 'banner_from')::timestamptz, banner_until = (w ->> 'banner_until')::timestamptz,
      live = coalesce((w ->> 'live')::boolean, live), school_id = case when every then null else coalesce(cur.school_id, s) end
     where id = id_;
    return id_;
  end if;
  insert into draw_weeks (school_id, prompt, blurb, scene, opens_at, closes_at, banner_from, banner_until, live, created_by)
  values (case when every then null else s end, btrim(w ->> 'prompt'), nullif(btrim(coalesce(w ->> 'blurb', '')), ''), coalesce(w ->> 'scene', 'meadow'),
          (w ->> 'opens_at')::timestamptz, (w ->> 'closes_at')::timestamptz, (w ->> 'banner_from')::timestamptz, (w ->> 'banner_until')::timestamptz, coalesce((w ->> 'live')::boolean, true), auth.uid())
  returning id into id_;
  return id_;
end $$;
create or replace function public.draw_week_delete(id_ uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cur public.draw_weeks;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  select * into cur from draw_weeks where id = id_;
  if cur.id is null or (cur.school_id is null and not public.is_admin()) or (cur.school_id is not null and cur.school_id <> public.my_school()) then raise exception 'that one isn''t yours to change'; end if;
  delete from draw_weeks where id = id_;
end $$;

create or replace function public.banners_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'path', b.image_path, 'credit', b.credit, 'active', b.active, 'position', b.position) order by b.position, b.created_at), '[]'::jsonb)
    from school_banners b where b.school_id = public.my_school()) end
$$;
create or replace function public.banner_add(path_ text, credit_ text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid; s uuid := public.my_school();
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  if coalesce(path_, '') = '' then raise exception 'pick a photo'; end if;
  if (select count(*) from school_banners where school_id = s) >= 24 then raise exception 'that''s the most photos a school can keep. remove one first'; end if;
  insert into school_banners (school_id, image_path, credit, position, created_by)
  values (s, path_, nullif(btrim(coalesce(credit_, '')), ''), coalesce((select max(position) + 1 from school_banners where school_id = s), 0), auth.uid()) returning id into id_;
  return id_;
end $$;
create or replace function public.banner_set(id_ uuid, active_ boolean default null, position_ int default null, credit_ text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  update school_banners set active = coalesce(active_, active), position = coalesce(position_, position), credit = case when credit_ is null then credit else nullif(btrim(credit_), '') end
   where id = id_ and school_id = public.my_school();
end $$;
create or replace function public.banner_delete(id_ uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  delete from school_banners where id = id_ and school_id = public.my_school();
end $$;
/** Which ride the goose takes along this school's banner. Null goes by the season; 'none' leaves the goose off. */
create or replace function public.school_goose(ride_ text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  update schools set goose_ride = nullif(ride_, '') where id = public.my_school();
end $$;
/** Swap one of the built-in graphics (a goose scene) for an uploaded one, everywhere. A null path puts the original back. */
create or replace function public.art_set(key_ text, path_ text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'only rally''s team can change the graphics'; end if;
  if coalesce(path_, '') = '' then delete from app_art where key = key_;
  else insert into app_art (key, image_path, updated_by) values (key_, path_, auth.uid()) on conflict (key) do update set image_path = excluded.image_path, updated_at = now(), updated_by = auth.uid(); end if;
end $$;

revoke execute on function public.home_look(), public.draw_field(uuid, int), public.drawing_submit(uuid, text, jsonb, text, text), public.drawing_mine_remove(uuid), public.drawing_vote(uuid),
  public.drawings_pending(), public.drawing_review(uuid, boolean), public.draw_weeks_list(), public.draw_week_save(jsonb), public.draw_week_delete(uuid),
  public.banners_list(), public.banner_add(text, text), public.banner_set(uuid, boolean, int, text), public.banner_delete(uuid), public.school_goose(text), public.art_set(text, text) from anon, public;
grant execute on function public.home_look(), public.draw_field(uuid, int), public.drawing_submit(uuid, text, jsonb, text, text), public.drawing_mine_remove(uuid), public.drawing_vote(uuid),
  public.drawings_pending(), public.drawing_review(uuid, boolean), public.draw_weeks_list(), public.draw_week_save(jsonb), public.draw_week_delete(uuid),
  public.banners_list(), public.banner_add(text, text), public.banner_set(uuid, boolean, int, text), public.banner_delete(uuid), public.school_goose(text), public.art_set(text, text) to authenticated;
