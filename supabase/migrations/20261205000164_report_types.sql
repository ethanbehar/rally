-- Comments and daily drop answers can be reported too (posts on interest pages and boards already could: they're posts).
alter type public.target_type add value if not exists 'comment';
alter type public.target_type add value if not exists 'drop';
alter table public.drop_answers add column if not exists id uuid not null default gen_random_uuid();
create unique index if not exists drop_answers_id on public.drop_answers (id);
