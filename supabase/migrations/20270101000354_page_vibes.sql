-- Three new blocks for club and booking pages: moving words, stickers, "right now". Only the lists of allowed blocks
-- change, so the two functions are edited where they stand instead of being written out again.
do $$
declare f record; d text; n int := 0;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'public' and p.prosrc like '%unknown block%' loop
    d := pg_get_functiondef(f.oid);
    if d like '%''ticker''%' then continue; end if;
    d := replace(d, 'kinds text[] := array[''text'',', 'kinds text[] := array[''ticker'',''stickers'',''now'',''text'',');
    d := replace(d, 'once text[] := array[', 'once text[] := array[''now'',');
    if d not like '%''ticker''%' then raise exception 'could not add the blocks to %', f.proname; end if;
    execute d; n := n + 1;
  end loop;
  raise notice 'changed % functions', n;
end $$;
