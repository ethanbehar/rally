-- Hours for every building, by kind, with different hours on weekends. A place can have several rows (one per set
-- of days). Seeded with typical RPI hours that admins can fix; the app says they're typical, not guaranteed.
-- the table was added to an older migration after that one had already run live, so make sure it exists
create table if not exists public.campus_hours (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id),
  name       text not null check (char_length(name) between 2 and 60),
  kind       text not null default 'food',
  days       smallint[] not null default '{0,1,2,3,4,5,6}',
  open_min   smallint not null check (open_min between 0 and 1439),
  close_min  smallint not null check (close_min between 1 and 1800),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.campus_hours enable row level security;
drop policy if exists campus_hours_read on public.campus_hours;
drop policy if exists campus_hours_insert on public.campus_hours;
drop policy if exists campus_hours_delete on public.campus_hours;
create policy campus_hours_read on public.campus_hours for select to authenticated using (school_id = public.my_school());
create policy campus_hours_insert on public.campus_hours for insert to authenticated
  with check (public.is_admin() and school_id = public.my_school() and created_by = auth.uid());
create policy campus_hours_delete on public.campus_hours for delete to authenticated using (public.is_admin() and school_id = public.my_school());
grant select, insert, delete on public.campus_hours to authenticated;

alter table public.campus_hours drop constraint if exists campus_hours_kind_check;
alter table public.campus_hours add constraint campus_hours_kind_check check (kind in ('food', 'study', 'gym', 'services', 'shops', 'other'));
alter table public.campus_hours add column if not exists building text check (char_length(building) <= 60);
alter table public.campus_hours add column if not exists note text check (char_length(note) <= 80);

do $$
declare sch uuid;
begin
  select id into sch from public.schools where short_name = 'RPI';
  if sch is null or exists (select 1 from public.campus_hours where school_id = sch and name = 'Commons Dining Hall') then return; end if;
  insert into public.campus_hours (school_id, name, kind, building, days, open_min, close_min, note) values
    (sch, 'Commons Dining Hall', 'food', 'Commons', '{1,2,3,4,5}', 420, 1260, 'all you care to eat'),
    (sch, 'Commons Dining Hall', 'food', 'Commons', '{0,6}', 600, 1260, 'brunch till 2'),
    (sch, 'Russell Sage Dining Hall', 'food', 'Russell Sage', '{1,2,3,4,5}', 450, 1200, null),
    (sch, 'Russell Sage Dining Hall', 'food', 'Russell Sage', '{0,6}', 660, 1140, null),
    (sch, 'BARH Dining Hall', 'food', 'BARH', '{0,1,2,3,4,5,6}', 660, 1380, 'late night till 11'),
    (sch, 'Blitman Dining Hall', 'food', 'Blitman Commons', '{1,2,3,4,5}', 450, 1170, null),
    (sch, 'Union food court', 'food', 'Rensselaer Union', '{1,2,3,4,5}', 480, 1320, null),
    (sch, 'Union food court', 'food', 'Rensselaer Union', '{0,6}', 660, 1200, null),
    (sch, 'The Rathskeller', 'food', 'Rensselaer Union', '{1,2,3,4,5}', 660, 1440, null),
    (sch, 'Library café', 'food', 'Folsom Library', '{1,2,3,4,5}', 480, 1200, 'coffee and grab and go'),
    (sch, 'Folsom Library', 'study', 'Folsom Library', '{1,2,3,4}', 480, 1560, 'open till 2 am'),
    (sch, 'Folsom Library', 'study', 'Folsom Library', '{5}', 480, 1320, null),
    (sch, 'Folsom Library', 'study', 'Folsom Library', '{6}', 600, 1320, null),
    (sch, 'Folsom Library', 'study', 'Folsom Library', '{0}', 600, 1560, null),
    (sch, 'Architecture Library', 'study', 'Greene Building', '{1,2,3,4,5}', 540, 1320, null),
    (sch, 'Rensselaer Union', 'study', 'Rensselaer Union', '{0,1,2,3,4,5,6}', 420, 1500, 'building hours'),
    (sch, 'Mueller Center', 'gym', 'Mueller Center', '{1,2,3,4,5}', 360, 1380, 'bring your id'),
    (sch, 'Mueller Center', 'gym', 'Mueller Center', '{0,6}', 540, 1260, null),
    (sch, 'ECAV pool', 'gym', 'ECAV', '{1,2,3,4,5}', 420, 1200, 'lap swim'),
    (sch, 'ECAV pool', 'gym', 'ECAV', '{0,6}', 720, 1020, null),
    (sch, 'Student Health Center', 'services', 'Academy Hall', '{1,2,3,4,5}', 510, 1020, 'call ahead for appointments'),
    (sch, 'Counseling Center', 'services', 'Academy Hall', '{1,2,3,4,5}', 510, 1020, null),
    (sch, 'Mail Center', 'services', 'Rensselaer Union', '{1,2,3,4,5}', 540, 1020, 'package pickup'),
    (sch, 'Mail Center', 'services', 'Rensselaer Union', '{6}', 600, 840, null),
    (sch, 'Registrar', 'services', 'Academy Hall', '{1,2,3,4,5}', 510, 1020, null),
    (sch, 'Bursar', 'services', 'Academy Hall', '{1,2,3,4,5}', 510, 1020, null),
    (sch, 'Help desk (DotCIO)', 'services', 'VCC', '{1,2,3,4,5}', 480, 1020, 'laptop and account help'),
    (sch, 'Campus bookstore', 'shops', 'Rensselaer Union', '{1,2,3,4,5}', 540, 1080, null),
    (sch, 'Campus bookstore', 'shops', 'Rensselaer Union', '{6}', 660, 960, null),
    (sch, 'Union market', 'shops', 'Rensselaer Union', '{0,1,2,3,4,5,6}', 480, 1380, 'snacks and essentials'),
    (sch, 'Print shop', 'shops', 'Rensselaer Union', '{1,2,3,4,5}', 540, 1020, null);
end $$;
