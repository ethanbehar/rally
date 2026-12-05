-- A passport belongs to the community you're looking at: the places you've been and want to go at this school,
-- not every school's mixed together (an admin switching into the sample campus sees its passport there).
do $$
declare src text;
begin
  select pg_get_functiondef(p.oid) into src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'passport' limit 1;
  if src is null or src ~ 'pl\.school_id = public\.my_school\(\)' then return; end if;
  src := replace(src, 'where v.author_id = who group by pl.id', 'where v.author_id = who and pl.school_id = public.my_school() group by pl.id');
  src := replace(src, 'where not pl.hidden and (', 'where not pl.hidden and pl.school_id = public.my_school() and (');
  execute src;
end $$;
