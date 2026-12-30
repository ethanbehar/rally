-- Minimal stand-in for the pieces of Supabase the migrations rely on, so the
-- schema, rules and functions can be tested on plain Postgres.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin nologin;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  created_at timestamptz default now(),
  last_sign_in_at timestamptz,          -- real Supabase has these two; the claim-link pass reads them
  raw_user_meta_data jsonb
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
$$;
grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;
grant select, delete on auth.users to authenticated;
