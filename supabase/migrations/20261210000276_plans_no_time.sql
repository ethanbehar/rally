-- A plan without a time ("tacos friday 7", the time in the title, or just "dinner?"). Sent with no time, it keeps a
-- placeholder three days out so it lists, sorts last and its chat fades after; it shows no time anywhere.
alter table public.plans add column if not exists timeless boolean not null default false;

create or replace function public.plans_timeless() returns trigger language plpgsql as $$
begin
  if new.at is null then new.timeless := true; new.at := now() + interval '3 days'; end if;
  return new;
end $$;
drop trigger if exists plans_timeless on public.plans;
create trigger plans_timeless before insert on public.plans for each row execute function public.plans_timeless();

create or replace function public.plan_get(p uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', pl.id, 'what', pl.what, 'place', pl.place, 'at', case when pl.timeless then null else pl.at end, 'timeless', pl.timeless, 'seats', pl.seats, 'everyone', pl.everyone, 'thread_id', pl.thread_id, 'stops', pl.stops,
           'cancelled', pl.cancelled_at is not null, 'mine', pl.host_id = auth.uid(),
           'host', jsonb_build_object('id', h.id, 'full_name', h.full_name, 'avatar_path', h.avatar_path),
           'me', (select status from plan_people where plan_id = pl.id and user_id = auth.uid()),
           'people', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'full_name', u.full_name, 'avatar_path', u.avatar_path, 'status', pp.status) order by case pp.status when 'in' then 0 when 'asked' then 1 else 2 end, pp.at), '[]'::jsonb)
                        from plan_people pp join profiles u on u.id = pp.user_id where pp.plan_id = pl.id and (pp.status = 'in' or pl.host_id = auth.uid() or pp.user_id = auth.uid())))
    from plans pl join profiles h on h.id = pl.host_id
   where pl.id = p and (pl.host_id = auth.uid() or exists (select 1 from plan_people where plan_id = pl.id and user_id = auth.uid()) or (pl.everyone and public.are_friends(auth.uid(), pl.host_id)))
$$;
