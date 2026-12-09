-- Links never have spaces (Ethan, Dec 9: "rallyu.app/rally u/esoc"). A school's part of a link is its short name
-- lowercased with everything but letters and digits dropped: "Rally U" → rallyu, "RPI" → rpi. Every function that
-- builds or reads that part now goes through school_key, on both sides, so an old link with a space still works.
create or replace function public.school_key(t text) returns text
language sql immutable parallel safe as $$ select regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', '', 'g') $$;
grant execute on function public.school_key(text) to anon, authenticated;

do $$
declare r record; src text; out text;
begin
  for r in select x.def from (select pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                                where n.nspname = 'public' and p.prokind = 'f' and p.proname <> 'school_key') x
            where x.def ~* 'lower\(\s*(s\.|sc\.|sch\.)?short_name\s*\)' loop
    src := r.def;
    -- looking a school up by the link part
    out := regexp_replace(src, 'lower\(\s*((s|sc|sch)\.)?short_name\s*\)\s*=\s*lower\(\s*(short|k|school|s_key|key)\s*\)', 'public.school_key(\1short_name) = public.school_key(\3)', 'gi');
    -- building the link part
    out := regexp_replace(out, '''school''\s*,\s*lower\(\s*((s|sc|sch)\.)?short_name\s*\)', '''school'', public.school_key(\1short_name)', 'gi');
    if out <> src then execute out; end if;
  end loop;
end $$;
