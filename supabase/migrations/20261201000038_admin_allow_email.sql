-- Admins can let one specific person in who doesn't have a school email yet (a partner, an advisor,
-- an app reviewer). They join the admin's own school.
create or replace function public.allow_email(address text, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare em text := lower(trim(coalesce(address, '')));
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'that doesn''t look like an email'; end if;
  insert into public.review_accounts (email, school_id, note) values (em, public.my_school(), nullif(trim(coalesce(why, '')), ''))
    on conflict (email) do update set note = excluded.note;
end $$;

create or replace function public.allowed_emails() returns table (email text, note text)
language sql stable security definer set search_path = public as $$
  select r.email::text, r.note from public.review_accounts r where public.is_admin() and r.school_id = public.my_school() order by 1;
$$;

create or replace function public.disallow_email(address text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  delete from public.review_accounts where email = lower(trim(address)) and school_id = public.my_school();
end $$;
grant execute on function public.allow_email(text, text), public.allowed_emails(), public.disallow_email(text) to authenticated;
