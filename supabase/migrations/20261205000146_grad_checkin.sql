-- A graduation check-in once a school year (from mid August, and again from mid January), on everyone's home page:
-- "still finishing in may 2027?" Plans change (a semester early, a year late), and the term only becomes final
-- when you say so. Any answer counts as checked in.
alter table public.profiles add column if not exists grad_checked_at timestamptz;

create or replace function public.my_graduation(answer text, y int default null, m int default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if (select role from profiles where id = me) = 'alum' then raise exception 'you''ve already graduated'; end if;
  perform set_config('rally.bypass', 'on', true);
  if answer = 'yes' then update profiles set grad_status = 'graduating' where id = me;
  elsif answer = 'confirm' then null;
  elsif answer = 'term' then
    if y is null or y < extract(year from now())::int - 1 or y > extract(year from now())::int + 8 or m not in (5, 12) then raise exception 'pick a semester'; end if;
    update profiles set class_year = y, grad_month = m, grad_status = null, grad_asked_at = null where id = me;
  elsif answer = 'grad' then update profiles set grad_status = 'grad' where id = me;
  elsif answer = 'away' then update profiles set grad_status = 'away' where id = me;
  elsif answer = 'back' then update profiles set grad_status = null where id = me;
  else raise exception 'pick an answer'; end if;
  update profiles set grad_checked_at = now() where id = me;
end $$;
