-- Searching for a person to message: everyone at the community on screen, by name, friends first. People who've
-- blocked you (or you them), paused or deleted accounts and yourself never come back. Messaging someone who isn't a
-- friend is a message request, as it always was; group chats stay friends only.
create or replace function public.people_find(q text) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select lower(btrim(coalesce(q, ''))) as s)
  select coalesce(jsonb_agg(x order by (x ->> 'friend')::boolean desc, x ->> 'full_name'), '[]'::jsonb) from (
    select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'class_year', p.class_year, 'major', p.major,
             'friend', public.are_friends(auth.uid(), p.id)) as x
      from profiles p, t
     where length(t.s) >= 2 and p.school_id = public.my_school() and p.id <> auth.uid()
       and p.deleted_at is null and p.suspended_at is null and p.full_name is not null and p.onboarded
       and not public.is_blocked_between(auth.uid(), p.id)
       and (lower(p.full_name) like t.s || '%' or lower(p.full_name) like '% ' || t.s || '%')
     order by public.are_friends(auth.uid(), p.id) desc, p.full_name
     limit 25) y
$$;
revoke execute on function public.people_find(text) from anon, public;
grant execute on function public.people_find(text) to authenticated;
