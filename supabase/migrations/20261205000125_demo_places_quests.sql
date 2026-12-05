-- The rest of the sample campus out of RPI: the places around Troy, the activities at them, the pizza quest and
-- the sample deals were all put in for the demo, so they move to the sample campus too. RPI's campus tab starts
-- empty and fills with what its own students add. Lists saved at RPI are cleared (they were all sample places).
do $$
declare demo uuid; rpi uuid; r record; n int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  select id into rpi from public.schools where short_name = 'RPI';
  if demo is null or rpi is null then return; end if;
  perform set_config('rally.bypass', 'on', true);

  update public.places set school_id = demo where school_id = rpi;
  update public.quests set school_id = demo where school_id = rpi;
  begin
    update public.deals d set school_id = demo where d.school_id = rpi
      and (d.created_by is null or exists (select 1 from public.profiles p where p.id = d.created_by and p.school_id = demo));
  exception when others then raise notice 'deals skipped (%)', sqlerrm;
  end;

  delete from public.bucket_items b using public.profiles p where p.id = b.user_id and p.school_id = rpi;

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

end $$;
