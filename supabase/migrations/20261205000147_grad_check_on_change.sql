-- changing your class year yourself counts as the graduation check-in (no asking again the same term)
create or replace function public.grad_year_touched() returns trigger
language plpgsql as $$
begin
  if new.class_year is distinct from old.class_year or new.grad_month is distinct from old.grad_month then new.grad_checked_at := now(); end if;
  return new;
end $$;
drop trigger if exists grad_year_touched on public.profiles;
create trigger grad_year_touched before update of class_year, grad_month on public.profiles for each row execute function public.grad_year_touched();
