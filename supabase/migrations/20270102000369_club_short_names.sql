-- What people call a club: "UPAC", "ASA". Optional, up to 8 letters or numbers, set by its officers in page settings. It's the letters on its
-- picture until there's a logo, it stands in for a long name where there's no room, and searching it finds the club. (Jan 2)
alter table public.orgs add column if not exists short_name text;
alter table public.orgs drop constraint if exists orgs_short_name_ok;
alter table public.orgs add constraint orgs_short_name_ok check (short_name is null or short_name ~ '^[A-Za-z0-9&]{2,8}$');

create or replace function public.org_shorts() returns table (name text, short text) language sql stable security definer set search_path = public as $$
  select o.name, o.short_name from orgs o where o.short_name is not null and o.school_id = public.my_school() and o.status <> 'suspended' limit 2000
$$;
revoke all on function public.org_shorts() from public, anon;
grant execute on function public.org_shorts() to authenticated;

do $$
declare f text := pg_get_functiondef('public.org_top_save'::regproc);
begin
  if position('short_name' in f) > 0 then return; end if;
  f := replace(f, '  perform set_config(''rally.bypass'', ''on'', true);', '  if patch ? ''short_name'' and btrim(coalesce(patch ->> ''short_name'', '''')) <> '''' and btrim(patch ->> ''short_name'') !~ ''^[A-Za-z0-9&]{2,8}$'' then raise exception ''a short name is 2 to 8 letters or numbers''; end if;
  perform set_config(''rally.bypass'', ''on'', true);');
  f := replace(f, '    logo_path = case', '    short_name = case when patch ? ''short_name'' then nullif(btrim(patch ->> ''short_name''), '''') else short_name end,
    logo_path = case');
  execute f;
  if position('short_name' in pg_get_functiondef('public.org_top_save'::regproc)) = 0 then raise exception 'org_top_save did not take the short name'; end if;
end $$;
