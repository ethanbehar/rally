-- Songs, played in rally through the music service's own player (we never host audio): a link from Spotify, Apple
-- Music, YouTube or SoundCloud.
--   1. a "current song" on your profile
--   2. a song kind of daily drop ("what's on repeat?"): everyone answers with a link, friends' songs play in place
-- (No playlists on events: most would be made and never filled.)
create or replace function public.is_music_link(u text) returns boolean language sql immutable as $$
  select u ~* '^https://([a-z0-9-]+\.)?(open\.spotify\.com|spotify\.link|music\.apple\.com|youtube\.com|youtu\.be|music\.youtube\.com|soundcloud\.com|on\.soundcloud\.com)/' and char_length(u) <= 300
$$;

alter table public.profiles add column if not exists song_url text;
alter table public.profiles drop constraint if exists profiles_song_url_check;
alter table public.profiles add constraint profiles_song_url_check check (song_url is null or public.is_music_link(song_url));

alter table public.drop_prompts drop constraint if exists drop_prompts_kind_check;
alter table public.drop_prompts add constraint drop_prompts_kind_check check (kind in ('text', 'scale', 'pick', 'song'));
alter table public.drop_school_days drop constraint if exists drop_school_days_kind_check;
alter table public.drop_school_days add constraint drop_school_days_kind_check check (kind in ('text', 'scale', 'pick', 'song'));

-- on a song day, an answer has to be a song link
create or replace function public.drop_song_answer() returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.drop_days d where d.day = new.day and d.kind = 'song') and not public.is_music_link(trim(new.body)) then
    raise exception 'paste a song link from spotify, apple music, youtube or soundcloud';
  end if;
  new.body := trim(new.body);
  return new;
end $$;
drop trigger if exists drop_answers_song on public.drop_answers;
create trigger drop_answers_song before insert or update on public.drop_answers for each row execute function public.drop_song_answer();

-- a few song days in the rotation, spread out
insert into public.drop_prompts (position, body, kind)
select (select coalesce(min(position), 0) from public.drop_prompts) + v.i * 9, v.b, 'song' from (values
  (1, 'song of the day: what''s on repeat?'), (2, 'the song that gets you through finals'), (3, 'the song you''d play walking to class'),
  (4, 'your go-to song for a road trip'), (5, 'a song nobody here knows but should')) v(i, b)
where not exists (select 1 from public.drop_prompts where kind = 'song');

-- the drop editors can set a song day
create or replace function public.drop_prompt_save2(i uuid, b text, k text, o text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare out_id uuid;
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  b := lower(btrim(b));
  if char_length(b) < 3 or char_length(b) > 120 then raise exception 'keep it between 3 and 120 characters'; end if;
  if k not in ('text', 'scale', 'pick', 'song') then raise exception 'pick a kind'; end if;
  if k = 'pick' then
    o := array(select lower(btrim(x)) from unnest(coalesce(o, '{}')) x where btrim(x) <> '');
    if coalesce(array_length(o, 1), 0) <> 2 then raise exception 'a pick needs two choices'; end if;
  else o := null; end if;
  if i is null then
    insert into drop_prompts (body, kind, options, position, created_by) values (b, k, o, coalesce((select max(position) from drop_prompts), 0) + 1, auth.uid()) returning id into out_id;
  else
    update drop_prompts set body = b, kind = k, options = o where id = i returning id into out_id;
    update drop_days set body = b, kind = k, options = o where prompt_id = i and day = (now() at time zone 'America/New_York')::date
      and not exists (select 1 from drop_answers a where a.day = drop_days.day);
  end if;
  return out_id;
end $$;

create or replace function public.drop_queue_set(d date, b text, k text default 'text', o text[] default null, suggestion uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.drop_school(); today date := (now() at time zone 'America/New_York')::date;
begin
  if d <= today or d > today + 14 or extract(isodow from d) in (4, 6) then raise exception 'pick a day in the next two weeks (not a photo day)'; end if;
  b := lower(btrim(coalesce(b, '')));
  if char_length(b) < 3 or char_length(b) > 120 then raise exception 'keep it between 3 and 120 characters'; end if;
  if public.text_flag(b, false) is not null then raise exception 'reword that one'; end if;
  if k not in ('text', 'scale', 'pick', 'song') then raise exception 'pick a kind'; end if;
  if k = 'pick' then
    o := array(select lower(btrim(x)) from unnest(coalesce(o, '{}')) x where btrim(x) <> '');
    if coalesce(array_length(o, 1), 0) <> 2 then raise exception 'a pick needs two choices'; end if;
  else o := null; end if;
  insert into drop_school_days (school_id, day, body, kind, options, prompt_id, custom, set_by) values (s, d, b, k, o, null, true, auth.uid())
  on conflict (school_id, day) do update set body = excluded.body, kind = excluded.kind, options = excluded.options, prompt_id = null, custom = true, set_by = auth.uid();
  if suggestion is not null then update drop_suggestions set used_on = d where id = suggestion and school_id = s; end if;
end $$;

-- profiles show the song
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
         p.ride,
         case when f.hide_name and p.id <> auth.uid() then null else p.song_url end as song_url
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;
