-- An Instagram handle on your profile (clubs keep theirs in their page settings). Just the handle, checked to look like one.
alter table public.profiles add column instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$');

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
         case when f.hide_name and p.id <> auth.uid() then null else p.instagram end as instagram
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;
