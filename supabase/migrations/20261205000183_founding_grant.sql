-- Founding member badges, handed out by rally's team to people already on rally (the first crew at a school), with a
-- cap per school so the badge stays rare. The earlier route (people on a school's waiting list) is unchanged.
alter table public.schools add column if not exists founding_cap int not null default 50 check (founding_cap between 0 and 1000);

create or replace function public.founding_left() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then jsonb_build_object(
    'used', (select count(*) from profiles where school_id = public.my_school() and founding),
    'cap', (select founding_cap from schools where id = public.my_school())) end
$$;

create or replace function public.founding_set(u uuid, on_ boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s uuid; used int; cap int; had boolean;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  select school_id, founding into s, had from profiles where id = u;
  if s is null or s is distinct from public.my_school() then raise exception 'they''re not at this school'; end if;
  select count(*) into used from profiles where school_id = s and founding;
  select founding_cap into cap from schools where id = s;
  if on_ and not had and used >= cap then raise exception 'all % founding badges at this school are taken', cap; end if;
  perform set_config('rally.bypass', 'on', true);
  update profiles set founding = on_ where id = u;
  if on_ and not had then
    perform public.notify(u, 'org_approved', 'you''re a founding member', '/u/' || u, 'one of the first at your school. the badge is on your profile for good');
    used := used + 1;
  elsif not on_ and had then used := used - 1; end if;
  return jsonb_build_object('used', used, 'cap', cap);
end $$;
revoke execute on function public.founding_left(), public.founding_set(uuid, boolean) from anon, public;
grant execute on function public.founding_left(), public.founding_set(uuid, boolean) to authenticated;
