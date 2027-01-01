-- the new blocks are allowed on both kinds of page, and "right now" only once
do $$
declare d text; n int;
begin
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and prosrc like '%unknown block%' and prosrc like '%''ticker'',''stickers'',''now''%' and prosrc like '%once text[] := array[''now''%';
  assert n = 2, 'both page checks should know the new blocks, got ' || n;
end $$;
