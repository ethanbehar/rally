-- What a school leans toward: clubs or events. It only changes defaults (which side of the home switch opens first
-- once you're in a couple of orgs); nothing is added or taken away, and "my orgs" stays on home everywhere.
alter table public.schools add column if not exists focus text check (focus in ('clubs', 'events'));

create or replace function public.admin_school_focus(s uuid, focus_ text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update schools set focus = nullif(focus_, '') where id = s;
end $$;
revoke execute on function public.admin_school_focus(uuid, text) from anon, public;
grant execute on function public.admin_school_focus(uuid, text) to authenticated;
