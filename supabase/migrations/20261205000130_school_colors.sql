-- Each community gets its own colour for its tile (the school's real colour, shown soft), and the switcher reads it.
alter table public.schools add column if not exists color text check (color ~ '^#[0-9A-Fa-f]{6}$');
update public.schools set color = '#D6001C' where short_name = 'RPI' and color is null;
update public.schools set color = '#57068C' where short_name = 'NYU' and color is null;
update public.schools set color = '#C8878B' where name = 'Rally University' and color is null;

drop function if exists public.admin_schools();
create or replace function public.admin_schools() returns table (id uuid, name text, short_name text, home boolean, viewing boolean, people int, color text, city text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.short_name, s.id = p.school_id, s.id = public.my_school(),
         (select count(*)::int from public.profiles x where x.school_id = s.id and x.deleted_at is null),
         s.color, s.city
    from public.schools s, public.profiles p
   where p.id = auth.uid() and public.is_admin()
   order by s.id = p.school_id desc, s.name
$$;
revoke all on function public.admin_schools() from public, anon;
grant execute on function public.admin_schools() to authenticated;
