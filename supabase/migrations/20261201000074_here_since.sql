-- How long someone has been where they are: the time they got there, kept until they move somewhere else
-- (a new place name, or more than ~80 m away). Location pings in between leave it alone.
alter table public.user_locations add column here_since timestamptz not null default now();

create or replace function public.location_here_since() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.here_since := now(); return new; end if;
  if new.place_name is distinct from old.place_name
     or abs(new.lat - old.lat) * 111000 > 80 or abs(new.lng - old.lng) * 81500 > 80 then
    new.here_since := now();
  else
    new.here_since := old.here_since;
  end if;
  return new;
end $$;
create trigger user_locations_here_since before insert or update on public.user_locations
  for each row execute function public.location_here_since();
