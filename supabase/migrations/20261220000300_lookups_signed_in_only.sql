-- Lookup helpers that answer questions about a person or a pair of people ("is this id verified / suspended / an
-- admin", "are these two friends", "is this person an officer of that org") could be called by anyone holding the
-- site's public key, signed in or not. Nothing a signed-out visitor sees needs them: no policy that applies to
-- signed-out visitors and no view or caller-rights function uses them (checked Dec 20). Now only signed-in people
-- (and the server) can call them. Policies for signed-in people keep working: they run as "authenticated".
do $$
declare f text;
begin
  foreach f in array array[
    'public.are_friends(uuid, uuid)',
    'public.can_see_location(uuid, uuid)',
    'public.is_admin(uuid)',
    'public.is_blocked_between(uuid, uuid)',
    'public.is_home_ra(uuid, uuid)',
    'public.is_org_officer(uuid, uuid)',
    'public.is_suspended(uuid)',
    'public.is_thread_member(uuid, uuid)',
    'public.is_verified(uuid)',
    'public.org_role(uuid, uuid)'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke all on function %s from public, anon', f);
      execute format('grant execute on function %s to authenticated, service_role', f);
    end if;
  end loop;
end $$;
