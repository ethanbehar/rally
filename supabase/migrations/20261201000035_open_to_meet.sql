-- "open to meeting people": a switch on your profile that puts you in a list other students can browse.
create or replace function public.open_to_meet() returns table (id uuid, full_name text, avatar_path text, class_year int, major text)
language sql stable security definer set search_path = public as $$
  select c.id, c.full_name, c.avatar_path, c.class_year::int, c.major
  from public.profiles p join public.profile_cards c on c.id = p.id
  where p.school_id = public.my_school() and p.id <> auth.uid() and (p.privacy ->> 'open')::boolean
    and not public.is_blocked_between(auth.uid(), p.id) and not public.are_friends(auth.uid(), p.id)
  order by p.created_at desc limit 40;
$$;
grant execute on function public.open_to_meet() to authenticated;
