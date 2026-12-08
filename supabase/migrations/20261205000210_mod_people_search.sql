-- Moderators can look a person up at their school, by name or school email, and pause or un-pause them. It is a
-- search, not a list: nothing comes back until something is typed, at most 20 people, no export, and email
-- addresses only when the search was an email. Every search and every pause is written to the team's log, which
-- admins read in full.

create or replace function public.mod_find_people(q text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); t text := lower(btrim(coalesce(q, ''))); by_email boolean; out jsonb;
begin
  if not public.mod_ok(s) then raise exception 'mods only'; end if;
  if length(t) < 2 then return '[]'::jsonb; end if;
  by_email := position('@' in t) > 0;
  select coalesce(jsonb_agg(x order by x ->> 'full_name'), '[]'::jsonb) into out from (
    select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'class_year', p.class_year,
             'joined', p.created_at, 'suspended', p.suspended_at is not null, 'suspended_reason', p.suspended_reason,
             'email', case when by_email then p.school_email end,
             'reports', (select count(*) from reports r where r.status = 'open' and r.target_type = 'profile' and r.target_id = p.id),
             'orgs', (select count(*) from org_members m where m.user_id = p.id and m.status = 'active')) as x
      from profiles p
     where p.school_id = s and p.deleted_at is null and p.full_name is not null
       and (case when by_email then lower(p.school_email) = t else p.full_name ilike '%' || t || '%' end)
     limit 20) y;
  insert into admin_log (actor_id, role, tbl, op, row_id, who_id, summary)
  values (auth.uid(), case when public.is_admin() then 'admin' else 'mod' end, 'people', 'search', null,
          case when jsonb_array_length(out) = 1 then (out -> 0 ->> 'id')::uuid end,
          'looked up "' || left(btrim(q), 60) || '" · ' || jsonb_array_length(out) || ' found');
  return out;
end $$;

/** Pause someone at my school without a report to hang it on. Says why, for them and for the log. */
create or replace function public.mod_suspend(uid uuid, why text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.mod_ok((select school_id from profiles where id = uid)) then raise exception 'mods only'; end if;
  if uid = auth.uid() then raise exception 'that''s you'; end if;
  if public.is_admin(uid) or exists (select 1 from mods where user_id = uid) then raise exception 'ask an admin about someone on the team'; end if;
  if length(btrim(coalesce(why, ''))) < 3 then raise exception 'say why, in a few words'; end if;
  perform set_config('rally.bypass', 'on', true);
  update profiles set suspended_at = now(), suspended_reason = left(btrim(why), 200) where id = uid;
  insert into admin_log (actor_id, role, tbl, op, row_id, who_id, summary)
  values (auth.uid(), case when public.is_admin() then 'admin' else 'mod' end, 'profiles', 'pause', uid::text, uid, 'paused · ' || left(btrim(why), 120));
end $$;

revoke execute on function public.mod_find_people(text), public.mod_suspend(uuid, text) from anon, public;
grant execute on function public.mod_find_people(text), public.mod_suspend(uuid, text) to authenticated;

-- The check most moderator actions use asked whether you're a mod at that school but not whether this session had
-- passed two-step sign-in (is_mod and is_admin both require it). Now it does, like the rest.
create or replace function public.mod_ok(school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (school is not null and public.strong_session() and exists (select 1 from public.mods m where m.user_id = auth.uid() and m.school_id = school))
$$;
