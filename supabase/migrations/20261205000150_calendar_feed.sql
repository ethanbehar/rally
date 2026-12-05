-- a private link to your rally calendar, for Apple or Google Calendar to subscribe to (the calendar function reads it)
alter table public.profiles add column if not exists calendar_token text unique;

create or replace function public.my_calendar_token(fresh boolean default false) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := auth.uid(); t text;
begin
  if me is null then raise exception 'sign in first'; end if;
  select calendar_token into t from profiles where id = me;
  if t is null or fresh then
    t := encode(extensions.gen_random_bytes(16), 'hex');
    perform set_config('rally.bypass', 'on', true);
    update profiles set calendar_token = t where id = me;
  end if;
  return t;
end $$;
revoke all on function public.my_calendar_token(boolean) from public, anon;
grant execute on function public.my_calendar_token(boolean) to authenticated;
