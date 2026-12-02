-- Profiles you can see: your school's (as before), plus your own school's while an admin is looking at another one,
-- your friends at other schools, and anyone you're in a chat with. Without this a chat or friend list could come back
-- with empty people in it and the app would trip over them.
create or replace function public.my_real_school() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.profiles where id = auth.uid()
$$;

create or replace function public.shares_thread(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.thread_members x join public.thread_members y on y.thread_id = x.thread_id where x.user_id = a and y.user_id = b)
$$;

drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or (deleted_at is null and suspended_at is null and not public.is_blocked_between(auth.uid(), id)
         and (school_id = public.my_school() or school_id = public.my_real_school() or public.are_friends(auth.uid(), id) or public.shares_thread(auth.uid(), id))));
grant execute on function public.my_real_school(), public.shares_thread(uuid, uuid) to authenticated;
