-- A task only shows on the board (and can only be claimed) once the poster's card hold went through.
drop policy tasks_read on public.tasks;
create policy tasks_read on public.tasks for select to authenticated
  using (school_id = public.my_school() and not public.is_blocked_between(auth.uid(), poster_id) and (
    (status = 'open' and paid_held) or auth.uid() in (poster_id, claimer_id)));

create or replace function public.require_hold_before_claim() returns trigger
language plpgsql as $$
begin
  if old.status = 'open' and new.status = 'claimed' and not old.paid_held then
    raise exception 'this task isn''t ready yet';
  end if;
  return new;
end $$;
create trigger tasks_hold_before_claim before update on public.tasks
  for each row execute function public.require_hold_before_claim();

-- the poster can't flip paid_held themselves
create or replace function public.protect_task_columns() returns trigger
language plpgsql as $$
begin
  if auth.role() = 'authenticated' and current_user = 'authenticated'
     and (new.paid_held is distinct from old.paid_held or new.payment_intent_id is distinct from old.payment_intent_id) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger tasks_protect before update on public.tasks
  for each row execute function public.protect_task_columns();
