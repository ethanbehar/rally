-- The showcase club gets quick links (the link-in-bio row at the top of a club page).
do $$
declare demo uuid;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  update public.orgs set page = coalesce(page, '{}'::jsonb) || jsonb_build_object('links', jsonb_build_array(
      jsonb_build_object('label', 'apply to the spring build program', 'url', 'https://rallyu.app'),
      jsonb_build_object('label', 'demo day tickets · apr 18', 'url', 'https://rallyu.app'),
      jsonb_build_object('label', 'join the founders newsletter', 'url', 'https://rallyu.app'),
      jsonb_build_object('label', 'book founder office hours', 'url', 'https://rallyu.app')))
   where school_id = demo and name = 'Entrepreneurship Society';
end $$;
