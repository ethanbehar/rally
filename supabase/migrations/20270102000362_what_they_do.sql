-- What someone does in their own words ("wedding dj", "ceramics"), wherever their kind is shown. It's kept on their page; the
-- kind stays one of ours, so lists still know where they go.
CREATE OR REPLACE FUNCTION public.creators_list(kind text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'handle', c.handle, 'full_name', coalesce(c.name, p.full_name), 'stage', c.name is not null, 'avatar_path', coalesce(c.photo_path, p.avatar_path), 'kind', c.kind, 'does', c.page ->> 'does', 'price', c.price, 'area', c.area, 'proof', c.proof,
      'cover', (select m->>'path' from jsonb_array_elements(c.media) m where m->>'kind' = 'photo' limit 1),
      'work', (select coalesce(jsonb_agg(w.path), '[]'::jsonb) from (select m->>'path' as path from jsonb_array_elements(c.media) with ordinality as t(m, i) where m->>'kind' = 'photo' order by i limit 3) w),
      'stars', (select round(avg(x.stars)::numeric, 1) from (
                  select r.stars from creator_reviews r where r.about_id = p.id
                  union all select r.stars from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x)) order by c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.active and p.deleted_at is null and p.school_id = public.my_school() and (creators_list.kind is null or c.kind = creators_list.kind)
    and not public.is_blocked_between(auth.uid(), p.id) $function$

;
CREATE OR REPLACE FUNCTION public.creator_card_of(u uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('name', coalesce(c.name, p.full_name), 'stage', c.name is not null, 'handle', c.handle, 'kind', c.kind, 'does', c.page ->> 'does', 'photo', coalesce(c.photo_path, p.avatar_path), 'active', c.active)
  from creators c join profiles p on p.id = c.user_id where c.user_id = u $function$

;
CREATE OR REPLACE FUNCTION public.creator_pages_of(u uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.user_id, 'handle', c.handle, 'kind', c.kind, 'does', c.page ->> 'does', 'name', coalesce(c.name, p.full_name), 'photo', coalesce(c.photo_path, p.avatar_path),
      'role', (select x.role from creator_people x where x.creator_id = c.user_id and x.user_id = u)) order by c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.active and p.deleted_at is null and ((c.user_id = u and (c.show_owner or u = auth.uid())) or exists (select 1 from creator_people x where x.creator_id = c.user_id and x.user_id = u and x.status = 'in'))
    and not public.is_blocked_between(auth.uid(), u) $function$

;
