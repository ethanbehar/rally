-- Photo of the week can have a theme for the week, shown on the submit sheet. Admins set it.
alter table public.schools add column if not exists potw_theme text check (char_length(potw_theme) <= 60);
update public.schools set potw_theme = 'your study spot' where short_name = 'RPI' and potw_theme is null;
