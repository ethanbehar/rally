-- One page per person. A creator's booking page (their calendar, for gigs you ask about by date) now also carries
-- the fixed-price things they offer with time slots (services), and one list of reviews: the ones left after a
-- booked date together with the ones left on their services. The services page is the one place to browse both.
create or replace function public.creator_page(handle text default null, u uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'school', (select short_name from schools where id = p.school_id),
    'kind', c.kind, 'handle', c.handle, 'bio', c.bio, 'price', c.price, 'area', c.area, 'media', c.media, 'weekdays_open', c.weekdays_open,
    'mine', p.id = auth.uid(), 'active', c.active,
    'days', (select coalesce(jsonb_object_agg(d.day, d.state), '{}'::jsonb) from creator_dates d where d.user_id = p.id and d.day >= current_date - 1 and d.day < current_date + 400),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'price_cents', s.price_cents, 'duration_min', s.duration_min, 'photo', s.photo_paths[1]) order by s.created_at desc), '[]'::jsonb)
                   from services s where s.provider_id = p.id and s.active),
    'stars', (select round(avg(x.stars)::numeric, 1) from (
                select r.stars from creator_reviews r where r.about_id = p.id
                union all select r.stars from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('stars', x.stars, 'body', x.body, 'by', split_part(a.full_name, ' ', 1), 'at', x.created_at) order by x.created_at desc), '[]'::jsonb)
                  from (select r.stars, r.body, r.author_id, r.created_at from creator_reviews r where r.about_id = p.id
                        union all select r.stars, r.body, r.author_id, r.created_at from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x
                  join profiles a on a.id = x.author_id))
  from creators c join profiles p on p.id = c.user_id
  where p.deleted_at is null and (c.active or p.id = auth.uid())
    and ((creator_page.handle is not null and c.handle = lower(trim(leading '@' from creator_page.handle))) or (creator_page.u is not null and p.id = creator_page.u)) $$;
grant execute on function public.creator_page(text, uuid) to anon, authenticated;

create or replace function public.creators_list(kind text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'handle', c.handle, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'kind', c.kind, 'price', c.price, 'area', c.area,
      'cover', (select m->>'path' from jsonb_array_elements(c.media) m where m->>'kind' = 'photo' limit 1),
      'stars', (select round(avg(x.stars)::numeric, 1) from (
                  select r.stars from creator_reviews r where r.about_id = p.id
                  union all select r.stars from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x)) order by c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.active and p.deleted_at is null and p.school_id = public.my_school() and (creators_list.kind is null or c.kind = creators_list.kind)
    and not public.is_blocked_between(auth.uid(), p.id) $$;
grant execute on function public.creators_list(text) to authenticated;
