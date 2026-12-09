-- Profiles get an album, not a song: a song on your profile is what every other app does; an album says more and
-- isn't. Album links only. `album_mine`: they made it (students who make music get it in front of their school).
-- Album links only (Spotify and Apple Music albums, YouTube Music album playlists, SoundCloud sets).
create or replace function public.is_album_link(u text) returns boolean language sql immutable as $$
  select public.is_music_link(u) and (u ~* 'open\.spotify\.com/(intl-[a-z-]+/)?album/' or (u ~* 'music\.apple\.com/.*/album/' and u !~* '[?&]i=')
                                      or u ~* 'music\.youtube\.com/playlist\?list=OLAK' or u ~* 'soundcloud\.com/[^/]+/sets/')
$$;
alter table public.profiles drop constraint if exists profiles_song_url_check;
alter table public.profiles rename column song_url to album_url;
update public.profiles set album_url = null where album_url is not null and not public.is_album_link(album_url);
alter table public.profiles add column if not exists album_mine boolean not null default false;   -- they made it
alter table public.profiles add constraint profiles_album_url_check check (album_url is null or public.is_album_link(album_url));
drop view if exists public.profile_cards;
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
         case when f.hide_name and p.id <> auth.uid() then null else p.album_url end as album_url,
         p.album_mine
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;
grant select on public.profile_cards to authenticated, anon;   -- as before the drop (default privileges)
