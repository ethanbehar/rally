-- Demo content that reads right in screenshots: a fitting cover for the game jam, and banners on demo orgs.
do $$
declare base text := 'https://rallyu.app/demo/';
begin
  update public.events e set cover_path = base || 'concert.jpg'
   where e.title = 'Weekend game jam' and e.cover_path = base || 'street.jpg'
     and exists (select 1 from public.profiles p where p.id = e.created_by and p.school_email like 'demo.%');

  update public.orgs o set page = coalesce(o.page, '{}'::jsonb) || jsonb_build_object('banner_path', base || (case
      when o.slug in ('demo-pickle', 'demo-run', 'demo-ski') then 'jump'
      when o.slug in ('demo-film', 'demo-photo') then 'sunset'
      when o.slug in ('demo-outing') then 'tree'
      when o.slug in ('demo-offbeat') then 'concert'
      when o.slug in ('demo-ko', 'demo-and') then 'costume'
      when o.slug in ('demo-board', 'demo-chess') then 'pumpkin'
      when o.slug in ('demo-esoc') then 'peoples'
      when o.slug in ('demo-union') then 'street'
      else 'leaves' end) || '.jpg')
   where o.slug like 'demo-%' and not (coalesce(o.page, '{}'::jsonb) ? 'banner_path')
     and exists (select 1 from public.profiles p where p.id = o.created_by and p.school_email like 'demo.%');
end $$;
