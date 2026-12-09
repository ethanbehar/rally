-- Everyone who offers a service gets a page of their own, like a small website: a banner, a line about what they do,
-- a few words, links, every service they offer, one calendar of open times across all of them (book straight from
-- it), and what people said. The page itself is `provider_pages`; the rest is gathered from services.
create table if not exists public.provider_pages (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  headline    text check (char_length(headline) <= 80),
  about       text check (char_length(about) <= 800),
  banner_path text check (char_length(banner_path) <= 300),
  links       text[] not null default '{}' check (cardinality(links) <= 3),
  updated_at  timestamptz not null default now()
);
alter table public.provider_pages enable row level security;   -- through the functions below

create or replace function public.provider_page(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p.id is null then null else jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'verified', p.verified, 'class_year', p.class_year, 'major', p.major,
    'mine', p.id = auth.uid(),
    'headline', pp.headline, 'about', pp.about, 'banner_path', pp.banner_path, 'links', coalesce(to_jsonb(pp.links), '[]'::jsonb),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'description', s.description, 'category', s.category,
                  'price_cents', s.price_cents, 'duration_min', s.duration_min, 'location_name', s.location_name, 'photo', s.photo_paths[1], 'active', s.active,
                  'stars', (select round(avg(stars)::numeric, 1) from service_reviews r where r.service_id = s.id),
                  'reviews', (select count(*) from service_reviews r where r.service_id = s.id)) order by s.active desc, s.created_at)
                 from services s where s.provider_id = p.id and (s.active or p.id = auth.uid())), '[]'::jsonb),
    -- open times across every service, the next three weeks
    'slots', coalesce((select jsonb_agg(jsonb_build_object('id', sl.id, 'service_id', sl.service_id, 'starts_at', sl.starts_at) order by sl.starts_at)
                 from service_slots sl join services s on s.id = sl.service_id
                where s.provider_id = p.id and s.active and sl.booked_by is null and sl.starts_at > now() and sl.starts_at < now() + interval '21 days'), '[]'::jsonb),
    'stars', (select round(avg(r.stars)::numeric, 1) from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id),
    'review_n', (select count(*) from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id),
    'booked_n', (select count(*) from service_slots sl join services s on s.id = sl.service_id where s.provider_id = p.id and sl.booked_by is not null and sl.starts_at < now()),
    'reviews', coalesce((select jsonb_agg(x order by x ->> 'at' desc) from (
                 select jsonb_build_object('stars', r.stars, 'body', r.body, 'at', r.created_at, 'service', s.title,
                          'by', split_part(a.full_name, ' ', 1), 'by_path', a.avatar_path, 'by_id', a.id) x
                   from service_reviews r join services s on s.id = r.service_id join profiles a on a.id = r.author_id
                  where s.provider_id = p.id and r.body is not null and not public.is_blocked_between(auth.uid(), r.author_id)
                  order by r.created_at desc limit 12) y), '[]'::jsonb)
  ) end
  from profiles p left join provider_pages pp on pp.user_id = p.id
  where p.id = u and p.school_id = public.my_school() and p.deleted_at is null
$$;

create or replace function public.provider_page_save(headline_ text, about_ text, banner_ text default null, links_ text[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into provider_pages (user_id, headline, about, banner_path, links, updated_at)
  values (auth.uid(), nullif(trim(headline_), ''), nullif(trim(about_), ''),
          case when banner_ is null or banner_ ~ '^https?://' or split_part(banner_, '/', 1) = auth.uid()::text then banner_ end,
          coalesce((select array_agg(l) from unnest(links_) l where l ~* '^https?://' and char_length(l) <= 200), '{}'), now())
  on conflict (user_id) do update set headline = excluded.headline, about = excluded.about, banner_path = excluded.banner_path, links = excluded.links, updated_at = now();
end $$;
revoke all on function public.provider_page(uuid), public.provider_page_save(text, text, text, text[]) from anon, public;
grant execute on function public.provider_page(uuid), public.provider_page_save(text, text, text, text[]) to authenticated;

-- the sample campus: whoever offers services there gets a filled-in page
do $$
declare demo uuid; r record; i int := 0;
  heads text[] := array['photos that look like you, not like a yearbook', 'calc and physics, explained slowly', 'fades, tapers, and the occasional bleach job'];
  abouts text[] := array['i shoot portraits, grad photos and club events. golden hour on the quad is my favorite. i send edited photos within a week.',
                         'i tutored my whole floor through calc 1 last year. i''ll work through your actual homework with you, not a textbook problem.',
                         'cutting hair since high school. bring a photo of what you want. i work out of my room in the north dorms.'];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  for r in select distinct provider_id from public.services where school_id = demo loop
    i := i + 1;
    insert into public.provider_pages (user_id, headline, about, banner_path)
    values (r.provider_id, heads[1 + (i - 1) % 3], abouts[1 + (i - 1) % 3], 'https://rallyu.app/demo/' || (array['ev/photog.jpg', 'ev/conf.jpg', 'street.jpg'])[1 + (i - 1) % 3])
    on conflict do nothing;
  end loop;
end $$;
