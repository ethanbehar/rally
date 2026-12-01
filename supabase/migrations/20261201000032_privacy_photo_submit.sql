-- "what people see": keep parts of your profile to friends only. And anyone can enter a photo for
-- photo of the week; upvotes count toward the winner.

alter table public.profiles add column privacy jsonb not null default '{}'::jsonb;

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
         coalesce((p.privacy ->> 'orgs')::boolean, false) and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) as orgs_hidden
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;

create or replace function public.submit_photo(path text, caption text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if coalesce(path, '') = '' then raise exception 'add a photo first'; end if;
  if (select count(*) from public.posts where author_id = auth.uid() and kind = 'recap' and org_id is null and created_at > now() - interval '7 days') >= 3 then
    raise exception 'three entries a week · try again next week';
  end if;
  insert into public.posts (school_id, author_id, kind, title, image_paths)
    values (public.my_school(), auth.uid(), 'recap', nullif(left(trim(coalesce(caption, '')), 120), ''), array[path]) returning id into pid;
  return pid;
end $$;
grant execute on function public.submit_photo(text, text) to authenticated;

create or replace function public.photo_of_week()
returns table (post_id uuid, image_path text, title text, org_name text, author_name text, comments int)
language sql stable security definer set search_path = public as $$
  select p.id, p.image_paths[1], p.title, o.name, a.full_name,
         (select count(*)::int from public.comments c where c.target_type = 'post' and c.target_id = p.id)
  from public.posts p
  left join public.orgs o on o.id = p.org_id
  left join public.profiles a on a.id = p.author_id
  where p.school_id = public.my_school() and p.kind = 'recap' and p.deleted_at is null
    and coalesce(array_length(p.image_paths, 1), 0) > 0 and p.created_at > now() - interval '7 days'
    and (p.author_id is null or (not public.is_suspended(p.author_id) and not public.is_blocked_between(auth.uid(), p.author_id)))
  order by ((select count(*) from public.post_votes v where v.post_id = p.id) + (select count(*) from public.comments c where c.target_type = 'post' and c.target_id = p.id)) desc, p.created_at desc limit 1
$$;
