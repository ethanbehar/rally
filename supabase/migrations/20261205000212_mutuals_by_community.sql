-- Someone who can switch communities (rally's team) saw a profile's mutual orgs and friends from the other community,
-- and friend suggestions from their own school while looking at another. Mutual friends, orgs and events on a
-- profile, and people you may know, now come only from the community on screen. (For everyone else there is one
-- community, so nothing changes.) A friendship itself still belongs to the people in it.
do $$
declare def text; n int;
begin
  def := pg_get_functiondef('public.profile_peek(uuid)'::regprocedure);
  n := length(def);
  def := replace(def, 'from public.profiles p where p.id in (select id from fr) and p.id in (select id from their) and p.id <> uid)',
                      'from public.profiles p where p.id in (select id from fr) and p.id in (select id from their) and p.id <> uid and p.school_id = public.my_school())');
  def := replace(def, 'join public.org_members theirs on theirs.org_id = o.id and theirs.user_id = uid and theirs.status = ''active''
      where me <> uid)', 'join public.org_members theirs on theirs.org_id = o.id and theirs.user_id = uid and theirs.status = ''active''
      where me <> uid and o.school_id = public.my_school())');
  def := replace(def, 'where me <> uid order by e.starts_at desc limit 8)', 'where me <> uid and e.school_id = public.my_school() order by e.starts_at desc limit 8)');
  -- three conditions, each the same length, must all have gone in
  if length(def) - n <> 3 * length(' and p.school_id = public.my_school()') then
    raise exception 'profile_peek: not every part was found (% characters added)', length(def) - n;
  end if;
  execute def;

  def := pg_get_functiondef('public.friends_of_friends()'::regprocedure);
  n := length(def);
  def := replace(def, '(select school_id from profiles where id = auth.uid()) as school', 'public.my_school() as school');
  if length(def) = n then raise exception 'friends_of_friends: school line not found'; end if;
  execute def;
end $$;

/** How many of my friends are in a community other than the one on screen. */
create or replace function public.friends_elsewhere() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from friendships f join profiles p on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
   where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id) and p.school_id is distinct from public.my_school() and p.deleted_at is null
$$;
revoke execute on function public.friends_elsewhere() from anon, public;
grant execute on function public.friends_elsewhere() to authenticated;

-- times in reminders read "7pm" now, like the rest of the app ("7:30pm" with minutes), not "7:00 pm"
do $$
declare f text; def text;
begin
  foreach f in array array['public.events_remind()', 'public.friend_going_nudge()'] loop
    def := pg_get_functiondef(f::regprocedure);
    if position('FMHH12:MI am''' in def) = 0 then raise exception '%: time format not found', f; end if;
    def := replace(def, 'lower(to_char(r.starts_at at time zone ''America/New_York'', ''FMHH12:MI am''))', 'replace(lower(to_char(r.starts_at at time zone ''America/New_York'', ''FMHH12:MIam'')), '':00'', '''')');
    def := replace(def, 'lower(to_char(e.starts_at at time zone ''America/New_York'', ''Dy FMHH12:MI am''))', 'replace(lower(to_char(e.starts_at at time zone ''America/New_York'', ''Dy FMHH12:MIam'')), '':00'', '''')');
    if position('FMHH12:MI am''' in def) > 0 then raise exception '%: time format left behind', f; end if;
    execute def;
  end loop;
end $$;
do $$ begin
  if replace(lower(to_char(timestamptz '2026-12-08 19:00:00-05' at time zone 'America/New_York', 'Dy FMHH12:MIam')), ':00', '') <> 'tue 7pm' then raise exception 'time format: %', lower(to_char(now(), 'Dy FMHH12:MIam')); end if;
end $$;
