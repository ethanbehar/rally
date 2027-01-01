-- A 3D campus someone made, opened inside rally from the campus page (RPI's is a student's fan project). The rally team
-- sees it until whoever made it says yes; then it's switched on for everyone.
alter table public.schools add column if not exists sim_url text check (sim_url ~ '^https://'), add column if not exists sim_on boolean not null default false;
update public.schools set sim_url = 'https://rpi-simulator.vercel.app' where short_name = 'RPI' and sim_url is null;

create or replace function public.campus_sim() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('url', s.sim_url, 'on', s.sim_on) from schools s
  where s.id = coalesce((select (public.current_school() ->> 'id')::uuid), (select school_id from profiles where id = auth.uid())) and s.sim_url is not null and (s.sim_on or public.is_admin()) $$;
create or replace function public.set_campus_sim(s uuid, yes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update schools set sim_on = yes where id = s and sim_url is not null;
end $$;
revoke all on function public.campus_sim(), public.set_campus_sim(uuid, boolean) from public, anon;
grant execute on function public.campus_sim(), public.set_campus_sim(uuid, boolean) to authenticated;
notify pgrst, 'reload schema';
