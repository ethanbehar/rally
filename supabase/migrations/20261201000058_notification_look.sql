-- Notifications can carry a picture (a person or an org) or a short label for their tile ("VOTE", "FREE"),
-- and a few samples so the tab isn't empty while the campus is still filling in.
alter table public.notifications add column if not exists image_path text;
alter table public.notifications add column if not exists tag text check (char_length(tag) <= 6);
alter table public.notifications add column if not exists sample boolean not null default false;

create or replace function public.seed_sample_notifications(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sch uuid; maya public.profiles; rocket public.orgs; ski public.orgs; esoc public.orgs; skiev uuid; pitch uuid;
begin
  select school_id into sch from public.profiles where id = uid;
  if sch is null or exists (select 1 from public.notifications where user_id = uid and sample) then return; end if;
  if not exists (select 1 from public.profiles where school_id = sch and school_email like 'demo.%') then return; end if;
  select * into maya from public.profiles where school_email = 'demo.maya@rpi.edu';
  select * into rocket from public.orgs where school_id = sch and slug = 'demo-rocket';
  select * into ski from public.orgs where school_id = sch and slug = 'demo-ski';
  select * into esoc from public.orgs where school_id = sch and slug = 'demo-esoc';
  select id into skiev from public.events where org_id = ski.id and title = 'Ski trips this season' limit 1;
  select id into pitch from public.events where school_id = sch and title ilike 'pitch night%' order by starts_at desc limit 1;
  insert into public.notifications (user_id, kind, title, body, link, image_path, tag, sample, created_at) values
    (uid, 'vote', 'pitch night · live vote', 'voting is open for the crowd favorite. 4 teams, one vote each.', case when pitch is not null then '/event/' || pitch end, null, 'VOTE', true, now() - interval '1 minute'),
    (uid, 'free_food', 'free food nearby', 'cookies in the student union lobby · chemistry dept · until they run out', '/map', null, 'FREE', true, now() - interval '2 minutes'),
    (uid, 'org_announce', coalesce(rocket.name, 'Rocket Society') || ' · announcement', 'Night of Demos is Thursday at 7 in the Engineering Center atrium. Setup crew, come at 6.', case when rocket.id is not null then '/org/' || rocket.id end, rocket.logo_path, null, true, now() - interval '9 minutes'),
    (uid, 'message', coalesce(split_part(maya.full_name, ' ', 1) || ' ' || left(split_part(maya.full_name, ' ', 2), 1) || '.', 'Maya R.'), 'are you coming thursday?? we need people to run the launch', '/social', maya.avatar_path, null, true, now() - interval '10 minutes'),
    (uid, 'election', 'rocket society · elections', '4 people are running for president and treasurer. vote by friday.', case when rocket.id is not null then '/org/' || rocket.id end, rocket.logo_path, null, true, now() - interval '1 hour'),
    (uid, 'org_announce', coalesce(ski.name, 'Ski & Snowboard') || ' · announcement', 'First trip of the season! Bus sign-ups close Friday at midnight. Rentals are sorted at the mountain.', case when skiev is not null then '/event/' || skiev end, ski.logo_path, null, true, now() - interval '1 hour 5 minutes'),
    (uid, 'org_announce', coalesce(esoc.name, 'Entrepreneurship Society') || ' · announcement', 'Founders summit schedule is up. Workshops start at 10, pitches at 2.', case when esoc.id is not null then '/org/' || esoc.id end, esoc.logo_path, null, true, now() - interval '3 hours');
end $$;
revoke all on function public.seed_sample_notifications(uuid) from public, anon, authenticated;

-- everyone real who's already here, and anyone who finishes signing up from now on
select public.seed_sample_notifications(p.id) from public.profiles p where p.school_email not like 'demo.%' and p.onboarded and p.deleted_at is null;

create or replace function public.sample_notifications_on_start() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.onboarded and not coalesce(old.onboarded, false) and new.school_email not like 'demo.%' then perform public.seed_sample_notifications(new.id); end if;
  return new;
end $$;
drop trigger if exists profiles_sample_notifications on public.profiles;
create trigger profiles_sample_notifications after update of onboarded on public.profiles
for each row execute function public.sample_notifications_on_start();
