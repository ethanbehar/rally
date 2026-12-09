-- One link per club everywhere: the public club page now knows the club's short handle, so its "share this club"
-- button hands out rallyu.app/<school>/<handle> too, the same link as sharing from the app.
do $$
declare src text;
begin
  src := pg_get_functiondef('public.public_club(text, text)'::regprocedure);
  if src !~ '''handle'', o\.handle' then
    execute replace(src, '''id'', o.id, ''slug'', o.slug,', '''id'', o.id, ''slug'', o.slug, ''handle'', o.handle, ''school_key'', public.school_key(s.short_name),');
  end if;
end $$;
