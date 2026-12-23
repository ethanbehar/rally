-- Talent and help are two places (Dec 22). Talent is the visual one: DJs, photographers, videographers, designers and
-- artists, shown by their work. Tutors sit with the everyday help (haircuts, tech, moving). So: two more kinds of
-- creator, and the list carries a few pieces of work for the big cards.
do $$ declare n text; begin
  for n in select conname from pg_constraint where conrelid = 'public.creators'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%' loop
    execute format('alter table public.creators drop constraint %I', n);
  end loop;
end $$;
alter table public.creators add constraint creators_kind_check check (kind in ('dj', 'photographer', 'videographer', 'designer', 'artist', 'tutor', 'other'));

create or replace function public.creators_list(kind text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'handle', c.handle, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'kind', c.kind, 'price', c.price, 'area', c.area,
      'cover', (select m->>'path' from jsonb_array_elements(c.media) m where m->>'kind' = 'photo' limit 1),
      'work', (select coalesce(jsonb_agg(w.path), '[]'::jsonb) from (select m->>'path' as path from jsonb_array_elements(c.media) with ordinality as t(m, i) where m->>'kind' = 'photo' order by i limit 3) w),
      'stars', (select round(avg(x.stars)::numeric, 1) from (
                  select r.stars from creator_reviews r where r.about_id = p.id
                  union all select r.stars from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x)) order by c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.active and p.deleted_at is null and p.school_id = public.my_school() and (creators_list.kind is null or c.kind = creators_list.kind)
    and not public.is_blocked_between(auth.uid(), p.id) $$;
grant execute on function public.creators_list(text) to authenticated;
