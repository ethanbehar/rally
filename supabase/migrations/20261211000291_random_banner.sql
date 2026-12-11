-- New profiles start with a random duck scene instead of the plain colour, so the art shows up straight away and the
-- profile doesn't look empty (Ethan, Dec 11). Drawn from the scenes almost anyone would be happy with; the ones that
-- say a lot about you (coquette, gamer, party...) are left for people to pick themselves.
-- banner_given keeps what we handed out, so analytics can tell "kept the one we gave" from "picked this".
alter table public.profiles add column if not exists banner_given text;

create or replace function public.give_banner() returns trigger language plpgsql as $$
declare pool text[] := array['matcha','books','vinyl','film','gingham','plants','butterflies','moon','mountains','waves','planets','rainy','pizza','city','parachute','beach'];
begin
  if new.banner_path is null then
    new.banner_path := 'scene:' || pool[1 + floor(random() * array_length(pool, 1))::int];
    new.banner_given := new.banner_path;
  end if;
  return new;
end $$;
drop trigger if exists profiles_give_banner on public.profiles;
create trigger profiles_give_banner before insert on public.profiles for each row execute function public.give_banner();

create or replace function public.analytics_banners(days integer default 30, school uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 365)); res jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  with real_people as (
      select p.id, p.banner_path, p.banner_given from profiles p join schools s on s.id = p.school_id
       where p.deleted_at is null and not s.hidden and p.school_email not like 'demo.%' and (school is null or p.school_id = school)),
    now_ as (select banner_choice(banner_path) as k, count(*) as n from real_people group by 1),
    picks as (select b.choice as k, count(*) as n, count(distinct b.user_id) as people from banner_picks b join real_people r on r.id = b.user_id
               where b.at > since group by 1)
  select jsonb_build_object(
    'people', (select count(*) from real_people),
    'now', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc) from now_), '[]'::jsonb),
    'picks', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n, 'people', people) order by n desc) from picks), '[]'::jsonb),
    'changed', (select count(distinct b.user_id) from banner_picks b join real_people r on r.id = b.user_id where b.at > since),
    'given', (select count(*) from real_people where banner_given is not null),
    'kept_given', (select count(*) from real_people where banner_given is not null and banner_path = banner_given))
  into res;
  return res;
end $$;
