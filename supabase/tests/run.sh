#!/usr/bin/env bash
# Applies every migration to a throwaway Postgres database and runs the flow tests.
# Usage: supabase/tests/run.sh   (needs a local Postgres you can reach with psql)
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${DB:-rally_test}
PSQL=${PSQL:-psql}
$PSQL -q -c "drop database if exists $DB" postgres
$PSQL -q -c "drop role if exists anon" postgres 2>/dev/null || true
$PSQL -q -c "create database $DB" postgres
run() { $PSQL -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1" >/dev/null; echo "ok  $1"; }
for r in anon authenticated service_role supabase_auth_admin; do
  $PSQL -q -d "$DB" -c "do \$\$ begin if exists (select 1 from pg_roles where rolname='$r') then execute 'drop owned by $r'; end if; end \$\$" >/dev/null 2>&1 || true
done
# roles are cluster-wide; create them only if missing
$PSQL -q -d "$DB" -c "do \$\$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname='supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
end \$\$" >/dev/null
sed '/^create role/d' tests/00_supabase_shim.sql > /tmp/rally_shim.sql
run /tmp/rally_shim.sql
for f in migrations/*.sql; do run "$f"; done
run seed.sql
$PSQL -v ON_ERROR_STOP=1 -d "$DB" -f tests/10_flows.sql 2>&1 | grep -E "PASSED|ERROR|CONTEXT|psql:" || true
