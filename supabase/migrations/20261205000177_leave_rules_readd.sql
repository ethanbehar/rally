-- Leaving an org: the last person running it can't walk out and leave it with nobody (make someone else an officer
-- first), and rally's team stays in the rally account. Everyone else can leave as before.
create or replace function public.leave_org(o uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.member_role := (select role from public.org_members where org_id = o and user_id = auth.uid());
begin
  if r = 'owner' and (select count(*) from public.org_members where org_id = o and role = 'owner') = 1 then
    raise exception 'hand off ownership before leaving';
  end if;
  if r in ('officer', 'owner') and (select count(*) from public.org_members where org_id = o and role in ('officer', 'owner') and status = 'active') = 1 then
    raise exception 'you''re the only one running this. make someone else an officer first, then you can leave';
  end if;
  if coalesce((select is_rally from public.orgs where id = o), false) and public.is_mod() then
    raise exception 'you''re in this one because you''re on rally''s team';
  end if;
  delete from public.thread_members where user_id = auth.uid() and thread_id in (select id from public.threads where org_id = o);
  delete from public.org_members where org_id = o and user_id = auth.uid();
end $$;

-- put the founder back in RPI Robotics as an officer (left while testing the leave button)
do $$
declare me uuid; o uuid; n int;
begin
  select id into me from public.profiles where lower(school_email) = 'behare2@rpi.edu';
  if me is null then return; end if;
  select count(*), min(id::text)::uuid into n, o from public.orgs
   where school_id = (select school_id from public.profiles where id = me) and name ilike '%robotics%' and name ilike '%rpi%';
  if n <> 1 then
    select count(*), min(id::text)::uuid into n, o from public.orgs
     where school_id = (select school_id from public.profiles where id = me) and name ilike '%robotics%';
  end if;
  if n <> 1 or o is null then raise notice 'robotics org not found exactly once (%), nothing changed', n; return; end if;
  perform set_config('rally.bypass', 'on', true);
  insert into public.org_members (org_id, user_id, role, status) values (o, me, 'officer', 'active')
    on conflict (org_id, user_id) do update set role = 'officer', status = 'active';
  insert into public.thread_members (thread_id, user_id)
  select t.id, me from public.threads t where t.org_id = o
    on conflict do nothing;
end $$;
