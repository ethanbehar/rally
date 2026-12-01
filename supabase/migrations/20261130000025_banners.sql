-- Banners: a photo behind your profile, and one for the school that shows behind the tab headers.

alter table public.profiles add column banner_path text;
alter table public.schools add column banner_path text;

create or replace view public.profile_cards with (security_invoker = true) as
  select p.id, p.school_id,
         case when f.hide_name and p.id <> auth.uid() then 'Rally member' else p.full_name end as full_name,
         case when f.hide_photo and p.id <> auth.uid() then null else p.avatar_path end as avatar_path,
         p.class_year, p.major, p.pronouns, p.bio, p.hometown, p.verified, p.role, p.interests,
         case when f.hide_photo and p.id <> auth.uid() then null else p.banner_path end as banner_path
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;

-- admins choose the school's banner
create or replace function public.set_school_banner(path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.schools set banner_path = path where id = public.my_school();
end $$;
grant execute on function public.set_school_banner(text) to authenticated;
