#!/usr/bin/env bash
# Applies every migration in supabase/migrations to a fresh database on the throwaway Postgres (see start.sh), with
# stand-ins for the parts of Supabase the migrations use (auth, cron, net). Stops at the first migration that fails.
# Usage: tools/db/run.sh [database name]      then:  psql -h localhost -p 5433 -U postgres -d <name>
# To act as a signed-in person in a test:  set local role authenticated; select set_config('request.jwt.claim.sub', '<profile id>', true);
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
"$HERE/start.sh"; cd "$HERE/../../supabase"
DB=${1:-rally_test}; P="psql -h localhost -p 5433 -U postgres"
$P -q -c "drop database if exists $DB" postgres 2>/dev/null; $P -q -c "create database $DB" postgres
for r in anon authenticated service_role supabase_auth_admin; do $P -q -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname='$r') then create role $r nologin; end if; end \$\$" postgres; done
$P -q -c "alter role service_role bypassrls" postgres
sed '/^create role/d' tests/00_supabase_shim.sql | $P -q -v ON_ERROR_STOP=1 -d $DB >/dev/null || exit 1
$P -q -v ON_ERROR_STOP=1 -d $DB -f "$HERE/shim_more.sql" >/dev/null || exit 1
for f in migrations/*.sql; do
  sed 's/create extension if not exists pg_net with schema extensions;//; s/create extension if not exists pg_cron;//' "$f" | $P -q -v ON_ERROR_STOP=1 -d $DB 2>&1 | grep -v NOTICE | grep -B1 -A6 ERROR && { echo "FAILED $f"; exit 1; }
done
echo "all migrations applied: $(ls migrations | wc -l)"
