-- A project chat can be renamed by anyone in it (it had no way to change its name after it was made).
create or replace function public.rename_project(t uuid, new_name text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n text := left(btrim(coalesce(new_name, '')), 60);
begin
  if me is null then raise exception 'sign in first'; end if;
  if char_length(n) < 2 then raise exception 'give the project a name'; end if;
  if not exists (select 1 from public.threads where id = t and project) then raise exception 'that isn''t a project'; end if;
  if not public.is_thread_member(t, me) then raise exception 'only people in the project can rename it'; end if;
  update public.threads set name = n where id = t;
end $$;
revoke all on function public.rename_project(uuid, text) from public, anon;
grant execute on function public.rename_project(uuid, text) to authenticated;
