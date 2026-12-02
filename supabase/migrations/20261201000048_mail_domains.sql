-- Which mail service a school's addresses run on (gmail or outlook), so the sign-in screen can offer the right
-- "open your mail" button. Worked out once per domain from its public mail records by the mail-provider function
-- and kept here; a row can also be set by hand for schools whose records don't give it away.
create table if not exists public.mail_domains (
  domain     text primary key check (domain = lower(domain) and char_length(domain) between 3 and 120),
  provider   text check (provider in ('gmail', 'outlook')),   -- null: looked, couldn't tell
  by_hand    boolean not null default false,
  checked_at timestamptz not null default now()
);
alter table public.mail_domains enable row level security;   -- no policies: only the server function reads or writes it

insert into public.mail_domains (domain, provider, by_hand) values ('rpi.edu', 'outlook', true), ('nyu.edu', 'gmail', true)
  on conflict (domain) do nothing;
