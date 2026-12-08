-- Before you answer the daily drop you can see which friends already have (their faces and names), just not what
-- they said. Until now only a count came back, so the card said "no friends yet" right up until you answered.
create or replace function public.drop_friends_answered(d date default (now() at time zone 'America/New_York')::date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path) order by a.created_at desc), '[]'::jsonb)
    from public.drop_answers a join public.profiles p on p.id = a.user_id
   where a.day = d and a.user_id <> auth.uid() and public.are_friends(auth.uid(), a.user_id)
     and not public.is_suspended(a.user_id) and p.school_id = public.my_school()
$$;
revoke execute on function public.drop_friends_answered(date) from anon, public;
grant execute on function public.drop_friends_answered(date) to authenticated;
