-- Which profile banners people use, so we can decide whether to keep photo uploads (Ethan, Dec 11).
-- Every change of banner is logged (scene key, 'photo' or 'plain'); analytics_banners() shows what profiles have now
-- and what people picked in a period. Admins only.
create table if not exists public.banner_picks (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  school_id uuid,
  choice text not null,
  at timestamptz not null default now()
);
create index if not exists banner_picks_at on public.banner_picks (at);
alter table public.banner_picks enable row level security;

create or replace function public.banner_choice(path text) returns text language sql immutable as $$
  select case when path is null or path = '' then 'plain' when path like 'scene:%' then substr(path, 7) else 'photo' end
$$;

create or replace function public.log_banner_pick() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.banner_path is distinct from old.banner_path then
    insert into banner_picks (user_id, school_id, choice) values (new.id, new.school_id, banner_choice(new.banner_path));
  end if;
  return new;
end $$;
drop trigger if exists profiles_banner_pick on public.profiles;
create trigger profiles_banner_pick after update of banner_path on public.profiles for each row execute function public.log_banner_pick();

create or replace function public.analytics_banners(days integer default 30, school uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 365)); res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with real_people as (
      select p.id, p.banner_path from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)),
    now_ as (select banner_choice(banner_path) as k, count(*) as n from real_people group by 1),
    picks as (select b.choice as k, count(*) as n, count(distinct b.user_id) as people from banner_picks b join real_people r on r.id = b.user_id
               where b.at > since group by 1)
  select jsonb_build_object(
    'people', (select count(*) from real_people),
    'now', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc) from now_), '[]'::jsonb),
    'picks', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n, 'people', people) order by n desc) from picks), '[]'::jsonb),
    'changed', (select count(distinct b.user_id) from banner_picks b join real_people r on r.id = b.user_id where b.at > since))
  into res;
  return res;
end $$;
revoke all on function public.analytics_banners(integer, uuid) from public, anon;
grant execute on function public.analytics_banners(integer, uuid) to authenticated;
