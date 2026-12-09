-- The "by the numbers" boxes on the sample club pages looked like a dashboard. The facts stay, as a quiet line with no
-- heading and no coloured box, just under the first bit of text instead of at the very top.
do $$
declare demo uuid; r record; secs jsonb; st jsonb; rest jsonb; at int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  for r in select id, page from public.orgs where school_id = demo and page ? 'sections' loop
    secs := r.page -> 'sections';
    select jsonb_agg(x || jsonb_build_object('look', 'plain', 'title', '')) into st from jsonb_array_elements(secs) x where x ->> 'kind' = 'stats';
    if st is null then continue; end if;
    select coalesce(jsonb_agg(x order by n), '[]'::jsonb) into rest from jsonb_array_elements(secs) with ordinality t(x, n) where x ->> 'kind' <> 'stats';
    -- after the first text block on the landing page, or first if there isn't one
    select min(n) into at from jsonb_array_elements(rest) with ordinality t(x, n) where x ->> 'kind' = 'text' and coalesce(x ->> 'tab', 'home') = 'home';
    at := coalesce(at, 0);
    secs := coalesce((select jsonb_agg(x order by n) from jsonb_array_elements(rest) with ordinality t(x, n) where n <= at), '[]'::jsonb)
            || st || coalesce((select jsonb_agg(x order by n) from jsonb_array_elements(rest) with ordinality t(x, n) where n > at), '[]'::jsonb);
    update public.orgs set page = page || jsonb_build_object('sections', secs) where id = r.id;
  end loop;
end $$;
