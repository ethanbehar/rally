-- App Store review needs a working sign-in without a school email.
-- Add the reviewer's email here (and in App Store Connect's "sign-in required" notes);
-- they join the school you pick. Remove the row after approval if you like.
create table public.review_accounts (
  email     citext primary key,
  school_id uuid not null references public.schools (id),
  note      text
);
alter table public.review_accounts enable row level security;   -- no policies: invisible to the app

create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  em text := lower(coalesce(event -> 'user' ->> 'email', ''));
  dom text := split_part(em, '@', 2);
begin
  if exists (select 1 from public.review_accounts r where r.email = em) then return '{}'::jsonb; end if;
  if dom = '' or not exists (select 1 from public.schools s where dom = any (s.email_domains)) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Rally is for students right now. Use your school email.'));
  end if;
  return '{}'::jsonb;
end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  dom text := lower(split_part(new.email, '@', 2));
  sch uuid;
begin
  select school_id into sch from public.review_accounts where email = lower(new.email);
  if sch is null then
    select id into sch from public.schools where dom = any (email_domains) limit 1;
  end if;
  if sch is null then raise exception 'not a school email'; end if;
  insert into public.profiles (id, school_id, school_email) values (new.id, sch, lower(new.email))
  on conflict (id) do nothing;
  return new;
end $$;
