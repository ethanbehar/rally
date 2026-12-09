-- A club's public page gets a calendar: its campus-wide events from the last two months and the next four, with
-- the title, the time and the cover only. Where it is, who's going and the rest stay in the app for students.
do $$
declare src text;
begin
  src := pg_get_functiondef('public.public_club(text, text)'::regprocedure);
  if src ~ '''events'', ''\[\]''::jsonb' then
    execute replace(src, '''events'', ''[]''::jsonb,', '''events'', coalesce((select jsonb_agg(jsonb_build_object(''id'', e.id, ''title'', e.title, ''starts_at'', e.starts_at, ''cover_path'', e.cover_path) order by e.starts_at)
      from public.events e where e.org_id in (select public.org_ids_in_family(o.id)) and e.visibility = ''campus'' and e.status in (''scheduled'', ''live'')
        and e.starts_at between now() - interval ''60 days'' and now() + interval ''120 days'' and (e.publish_at is null or e.publish_at <= now())), ''[]''::jsonb),');
  end if;
end $$;
