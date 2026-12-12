-- "Maya shared this with you · message her" (Dec 11): a signed-in student who opens a friend's link can reply to them
-- in one tap. Nothing is created automatically; this only tells the app who sent it, and only to someone signed in
-- at the same school. (Anyone else still gets just the first name and picture, from sharer().)
create or replace function public.sharer_to_reply(code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'first', split_part(p.full_name, ' ', 1), 'avatar_path', p.avatar_path)
    from public.profiles p, public.profiles me
   where me.id = auth.uid() and p.id <> me.id and p.school_id = me.school_id
     and p.ref_code = lower(left(regexp_replace(coalesce(code, ''), '[^a-zA-Z0-9]', '', 'g'), 20))
     and p.deleted_at is null and p.suspended_at is null and coalesce(p.full_name, '') <> ''
   limit 1
$$;
revoke all on function public.sharer_to_reply(text) from public, anon;
grant execute on function public.sharer_to_reply(text) to authenticated;
