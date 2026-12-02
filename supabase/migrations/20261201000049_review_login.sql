-- The app stores' reviewers sign in as review@rallyu.app with a password (set in the Supabase
-- dashboard, never in this repo). The account lands at RPI beside the demo crew, already set up.
insert into public.review_accounts (email, school_id, note)
select 'review@rallyu.app', id, 'App Store and Google Play review' from public.schools where short_name = 'RPI'
on conflict (email) do nothing;

create or replace function public.review_profile_ready() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.review_accounts r where r.email = new.school_email) then
    new.full_name := coalesce(nullif(new.full_name, ''), 'App Review');
    new.class_year := coalesce(new.class_year, 2027);
    new.major := coalesce(new.major, 'computer science');
    new.onboarded := true;
    new.verified := true;
    new.verified_at := now();
  end if;
  return new;
end $$;
drop trigger if exists profiles_review_ready on public.profiles;
create trigger profiles_review_ready before insert on public.profiles
for each row execute function public.review_profile_ready();
