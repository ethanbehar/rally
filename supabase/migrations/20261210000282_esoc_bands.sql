-- Club page sections can be full-width bands now (a soft wash of the club's colour, the colour itself, or a photo),
-- so a long page breaks into parts. The sample Entrepreneurship Society shows a few.
do $$
declare demo uuid; o uuid; pg jsonb;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  select id, page into o, pg from public.orgs where school_id = demo and name = 'Entrepreneurship Society';
  if o is null or pg -> 'sections' is null then return; end if;
  pg := jsonb_set(pg, '{sections}', (select jsonb_agg(case s ->> 'id'
      when 'e2' then s || '{"look": "tint"}'
      when 'e5' then s || jsonb_build_object('look', 'photo', 'img', coalesce(s ->> 'img', 'https://rallyu.app/demo/ev/coffee.jpg'))
      when 'e6' then s || '{"look": "color"}'
      else s end order by ord) from jsonb_array_elements(pg -> 'sections') with ordinality t(s, ord)));
  update public.orgs set page = pg where id = o;
end $$;
