-- Posting an event as yourself (not as an org) is for small things: a study session, a pickup game. Two of those a
-- week can go campus-wide; past that, keep it invite only or post it from a club.
create or replace function public.personal_events_left() returns int
language sql stable security definer set search_path = public as $$
  select greatest(0, 2 - (select count(*)::int from events
                           where host_user_id = auth.uid() and org_id is null and visibility = 'campus' and created_at > now() - interval '7 days'))
$$;
create or replace function public.events_personal_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.org_id is not null or new.visibility <> 'campus' or public.is_admin() then return new; end if;
  if public.personal_events_left() <= 0 then
    raise exception 'you''ve used your 2 campus-wide posts this week · make it invite only, or post it as a club';
  end if;
  return new;
end $$;
create trigger events_personal_limit before insert on public.events for each row execute function public.events_personal_limit();
revoke all on function public.personal_events_left() from public, anon;
grant execute on function public.personal_events_left() to authenticated;
