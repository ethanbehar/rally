-- Paying for a task only needs a Stripe customer. The payout account is created later, when someone
-- first sets up where their money goes, so it can be empty until then.
alter table public.stripe_accounts alter column account_id drop not null;
