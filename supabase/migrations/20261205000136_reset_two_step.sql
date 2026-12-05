-- Losing your authenticator: another admin can clear your two-step setup from the team page, and you set it up
-- again next time you open the admin pages. (Clearing it can't switch anyone's powers on by itself: they still need
-- a fresh code.) Also clears Ethan's, which he removed from his phone.
create or replace function public.admin_reset_two_step(uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from public.admins where user_id = uid) and not exists (select 1 from public.mods where user_id = uid) then raise exception 'not on the team'; end if;
  delete from auth.mfa_factors where user_id = uid;
  insert into public.admin_log (actor_id, role, tbl, op, row_id, who_id, summary) values (auth.uid(), 'admin', 'two_step', 'reset', uid::text, uid, 'cleared two-step sign-in');
end $$;
revoke all on function public.admin_reset_two_step(uuid) from public, anon;
grant execute on function public.admin_reset_two_step(uuid) to authenticated;

delete from auth.mfa_factors f using public.admins a join public.profiles p on p.id = a.user_id
 where f.user_id = a.user_id and p.full_name ilike 'ethan behar%';
