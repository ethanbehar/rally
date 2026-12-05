-- Finishing the sample campus move. The first pass only knew a few "who made this" column names, so some sample
-- things stayed at RPI (services list them by provider_id), and things with no school of their own (joining a
-- quest, scoring a stop, going to an event, a like, a comment's row) still tied sample people to RPI's things.
-- Now, worked out from the foreign keys themselves:
--   1. anything at RPI that belongs to a sample person by any column pointing at a person moves to the sample campus
--   2. any row tying a sample person to something at another school is removed, and any row tying a real
--      student to something on the sample campus is removed
do $$
declare
  demo uuid; r record; s record; n int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  perform set_config('rally.bypass', 'on', true);

  -- 1. school tables: rows owned (by any person column) by a sample person, still at another school
  for r in
    select c.conrelid::regclass::text as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and array_length(c.conkey, 1) = 1
       and c.connamespace = 'public'::regnamespace
       and exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = c.conrelid::regclass::text and k.column_name = 'school_id')
       and c.conrelid::regclass::text not in ('profiles', 'schools', 'review_accounts', 'admins', 'homes')
  loop
    begin
      execute format('update public.%I x set school_id = $1 where x.school_id <> $1 and exists (select 1 from public.profiles p where p.id = x.%I and p.school_id = $1)', r.tbl, r.col) using demo;
      get diagnostics n = row_count;
      if n > 0 then raise notice 'moved % from % (by %)', n, r.tbl, r.col; end if;
    exception when others then raise notice 'skipped % (%)', r.tbl, sqlerrm;
    end;
  end loop;

  -- 2. link rows: a person column plus a column pointing at something that belongs to a school
  for r in
    select pc.conrelid::regclass::text as tbl, pa.attname as person, oa.attname as obj, oc.confrelid::regclass::text as target
      from pg_constraint pc
      join pg_attribute pa on pa.attrelid = pc.conrelid and pa.attnum = pc.conkey[1]
      join pg_constraint oc on oc.conrelid = pc.conrelid and oc.contype = 'f' and array_length(oc.conkey, 1) = 1
      join pg_attribute oa on oa.attrelid = oc.conrelid and oa.attnum = oc.conkey[1]
     where pc.contype = 'f' and pc.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass) and array_length(pc.conkey, 1) = 1
       and pc.connamespace = 'public'::regnamespace
       and oc.confrelid not in ('public.profiles'::regclass, 'auth.users'::regclass, 'public.schools'::regclass)
       and exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = oc.confrelid::regclass::text and k.column_name = 'school_id')
       and pc.conrelid::regclass::text not in ('profiles', 'admins', 'review_accounts')
  loop
    begin
      execute format(
        'delete from public.%I x using public.profiles p, %s t where p.id = x.%I and t.id = x.%I and t.school_id is not null and t.school_id <> p.school_id and (p.school_id = $1 or t.school_id = $1)',
        r.tbl, r.target, r.person, r.obj) using demo;
      get diagnostics n = row_count;
      if n > 0 then raise notice 'removed % from % (% -> %)', n, r.tbl, r.person, r.target; end if;
    exception when others then raise notice 'skipped % (%)', r.tbl, sqlerrm;
    end;
  end loop;

  -- comments point at their post or event by type, not a foreign key
  delete from public.comments c using public.profiles p, public.posts t
   where c.target_type = 'post' and t.id = c.target_id and p.id = c.author_id and t.school_id <> p.school_id and (p.school_id = demo or t.school_id = demo);
  delete from public.comments c using public.profiles p, public.events t
   where c.target_type = 'event' and t.id = c.target_id and p.id = c.author_id and t.school_id <> p.school_id and (p.school_id = demo or t.school_id = demo);
end $$;
