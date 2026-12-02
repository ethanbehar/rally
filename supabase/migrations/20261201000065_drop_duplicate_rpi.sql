-- Production has two RPI rows (the second made seconds after the first, empty). Remove the later one if nothing
-- uses it; if anything does, leave it alone and say so in the deploy log.
do $$
declare keep uuid; dup record;
begin
  select id into keep from public.schools where short_name = 'RPI' order by
    (select count(*) from public.profiles p where p.school_id = schools.id) desc, created_at limit 1;
  for dup in select id from public.schools where short_name = 'RPI' and id <> keep loop
    begin
      update public.schools set email_domains = '{}' where id = dup.id;
      delete from public.schools where id = dup.id;
      raise notice 'removed duplicate RPI %', dup.id;
    exception when foreign_key_violation then
      raise notice 'duplicate RPI % is in use, left in place', dup.id;
    end;
  end loop;
end $$;
