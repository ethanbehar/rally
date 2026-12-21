-- Task money rules (Dec 20):
--   * the poster pays a service fee of 10% + $1 on top of what the task pays (the doer still gets the full amount)
--   * a paid task is $5 or more (already a check on the tasks table)
--   * cashing out $25 or more is free; under $25 costs $2 (Stripe charges about that per account paid out in a month)
create or replace function public.task_fee_cents(pay integer) returns integer
language sql immutable as $$ select case when coalesce(pay, 0) <= 0 then 0 else round(pay * 0.10)::int + 100 end $$;
grant execute on function public.task_fee_cents(integer) to anon, authenticated, service_role;

create or replace function public.request_payout(amount_cents int, instant boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  bal int;
  -- under $25: $2. instant: Stripe's 1.5% (25¢ at least) on top, as before
  fee int := (case when amount_cents < 2500 then 200 else 0 end) + (case when instant then greatest(25, round(amount_cents * 0.015)::int) else 0 end);
  p uuid;
begin
  if not public.is_verified() then raise exception 'verification required: cashing out needs the check'; end if;
  if amount_cents < 500 then raise exception 'the minimum is $5'; end if;
  select coalesce(sum(l.amount_cents) filter (where l.kind in ('task_earning', 'payout', 'adjustment')), 0)
    into bal from public.ledger_entries l where l.user_id = auth.uid();
  if amount_cents > bal then raise exception 'that''s more than you have'; end if;
  insert into public.payouts (user_id, amount_cents, fee_cents, instant) values (auth.uid(), amount_cents, fee, instant) returning id into p;
  insert into public.ledger_entries (user_id, amount_cents, kind, note) values (auth.uid(), -amount_cents, 'payout', 'cash out ' || p);
  return p;
end $$;
