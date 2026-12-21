-- A task paid from a rally balance carries the same service fee as one paid by card (10% + $1): the hold is the
-- pay plus the fee, and cancelling an open task gives all of it back. (a poster can only cancel while the task is
-- still open, so there is no "cancelled after a claim" case to charge for.)
create or replace function public.hold_task_from_balance(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare tk public.tasks; bal int; due int;
begin
  select * into tk from public.tasks where id = t for update;
  if tk.poster_id is distinct from auth.uid() then raise exception 'not your task'; end if;
  if tk.paid_held then return; end if;
  if tk.status <> 'open' then raise exception 'this task isn''t open'; end if;
  due := tk.pay_cents + public.task_fee_cents(tk.pay_cents);
  select coalesce(sum(amount_cents) filter (where kind in ('task_earning', 'payout', 'adjustment')), 0) into bal
    from public.ledger_entries where user_id = auth.uid();
  if bal < due then raise exception 'not enough in your rally balance · use a card'; end if;
  insert into public.ledger_entries (user_id, amount_cents, kind, task_id, note) values (auth.uid(), -due, 'adjustment', t, 'held for ' || tk.title || ' (with the service fee)');
  update public.tasks set paid_held = true, paid_from_balance = true where id = t;
end $$;

create or replace function public.refund_balance_hold() returns trigger
language plpgsql security definer set search_path = public as $$
declare held int;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and old.paid_from_balance then
    -- give back exactly what was held (older holds had no fee)
    select -amount_cents into held from public.ledger_entries
     where task_id = old.id and user_id = old.poster_id and kind = 'adjustment' and amount_cents < 0 order by created_at desc limit 1;
    insert into public.ledger_entries (user_id, amount_cents, kind, task_id, note) values (old.poster_id, coalesce(held, old.pay_cents), 'adjustment', old.id, 'refund · ' || old.title);
  end if;
  return new;
end $$;
