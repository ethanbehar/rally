-- "Maya shared this with you": a club or event page opened from someone's link (?s=<their code>) says who sent it.
-- First name and picture only, and only for a code that belongs to a real, active student.
create or replace function public.sharer(code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('first', split_part(p.full_name, ' ', 1), 'avatar_path', p.avatar_path)
    from public.profiles p
   where p.ref_code = lower(left(regexp_replace(coalesce(code, ''), '[^a-zA-Z0-9]', '', 'g'), 20)) and p.deleted_at is null and p.suspended_at is null
     and coalesce(p.full_name, '') <> ''
   limit 1
$$;
grant execute on function public.sharer(text) to anon, authenticated;
