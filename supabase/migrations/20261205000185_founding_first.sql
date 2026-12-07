-- Founding member badges give themselves out: the first 25 people to finish signing up at a school get one. Rally's
-- team can still hand out a few more by hand (someone who brought the school on, or a whole club), up to 35 in all.
alter table public.schools add column if not exists founding_auto int not null default 25 check (founding_auto between 0 and 1000);
alter table public.schools alter column founding_cap set default 35;
update public.schools set founding_cap = 35 where founding_cap = 50;

create or replace function public.founding_first() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; lim int;
begin
  if new.founding or not new.onboarded or new.school_id is null or new.deleted_at is not null or new.school_email like 'demo.%' then return new; end if;
  if tg_op = 'UPDATE' and old.onboarded then return new; end if;
  -- one at a time per school, so two people finishing together can't both take the last badge
  perform pg_advisory_xact_lock(hashtext('founding:' || new.school_id::text));
  select founding_auto into lim from schools where id = new.school_id;
  select count(*) into n from profiles where school_id = new.school_id and founding and id <> new.id;
  if n < coalesce(lim, 0) then
    perform set_config('rally.bypass', 'on', true);
    perform set_config('rally.founding_auto', new.id::text, true);
    new.founding := true;
  end if;
  return new;
end $$;
drop trigger if exists profiles_founding_first on public.profiles;
create trigger profiles_founding_first before insert or update of onboarded on public.profiles
  for each row execute function public.founding_first();

-- told once the row is saved (a notification needs the person to exist)
create or replace function public.founding_first_tell() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.founding and current_setting('rally.founding_auto', true) = new.id::text then
    perform set_config('rally.founding_auto', '', true);
    perform public.notify(new.id, 'org_approved', 'you''re a founding member', '/u/' || new.id, 'one of the first at your school. the badge is on your profile for good');
  end if;
  return null;
end $$;
drop trigger if exists profiles_founding_first_tell on public.profiles;
create trigger profiles_founding_first_tell after insert or update of onboarded on public.profiles
  for each row execute function public.founding_first_tell();

-- how many are given, for the team: by hand it can go to the cap; the first `auto` give themselves out
create or replace function public.founding_left() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then jsonb_build_object(
    'used', (select count(*) from profiles where school_id = public.my_school() and founding),
    'cap', (select founding_cap from schools where id = public.my_school()),
    'auto', (select founding_auto from schools where id = public.my_school())) end
$$;

-- people already here: at each school the earliest to have finished signing up get the badges still free
do $$
declare s record; r record; free int;
begin
  perform set_config('rally.bypass', 'on', true);
  for s in select id, founding_auto from public.schools loop
    select s.founding_auto - count(*) into free from public.profiles where school_id = s.id and founding;
    if free > 0 then
      for r in select id from public.profiles where school_id = s.id and onboarded and not founding and deleted_at is null and school_email not like 'demo.%' order by created_at limit free loop
        update public.profiles set founding = true where id = r.id;
        perform public.notify(r.id, 'org_approved', 'you''re a founding member', '/u/' || r.id, 'one of the first at your school. the badge is on your profile for good');
      end loop;
    end if;
  end loop;
end $$;
