#!/bin/bash
# Starts a throwaway Postgres 16 on port 5433 (data in /home/claude/work/pg). Needs the postgresql-16 package and root.
D=${PGDIR:-/home/claude/work/pg}
pg_isready -h localhost -p 5433 -q && exit 0
mkdir -p "$D" && chown -R postgres "$D" && chmod o+x "$(dirname "$D")" "$(dirname "$(dirname "$D")")" 2>/dev/null
[ -d "$D/data" ] || su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust >/dev/null"
su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-c fsync=off -c listen_addresses=localhost -p 5433' -l $D/log start" >/dev/null; sleep 1
