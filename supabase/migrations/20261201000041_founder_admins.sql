-- The two founders are admins: moderation, the school banner, org claim codes, letting people in.
-- A founder who hasn't signed up yet becomes an admin the moment their profile is created.
create table public.founder_emails (email text primary key);
alter table public.founder_emails enable row level security;   -- no policies: the app can't read or change it
insert into public.founder_emails (email) values ('behare2@rpi.edu'), ('cng2018@nyu.edu');

insert into public.admins (user_id)
  select p.id from public.profiles p where lower(p.school_email) in (select email from public.founder_emails)
  on conflict do nothing;

create or replace function public.make_founder_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.founder_emails f where f.email = lower(new.school_email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger profiles_founder_admin after insert on public.profiles for each row execute function public.make_founder_admin();
