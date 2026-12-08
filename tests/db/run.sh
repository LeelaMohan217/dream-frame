#!/usr/bin/env bash
# Applies every migration to a throwaway Postgres cluster and runs the RLS /
# function tests against it as the `authenticated` role, the way the app does.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
[ -x "$bin/initdb" ] || { echo "Postgres server binaries not found"; exit 1; }

tmp="$(mktemp -d)"
port=54329
cleanup() { "$bin/pg_ctl" -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT

if [ "$(id -u)" = 0 ]; then
  chown -R postgres "$tmp"; as() { su postgres -s /bin/bash -c "$*"; }
else
  as() { bash -c "$*"; }
fi
as "'$bin/initdb' -D '$tmp/data' -U postgres -A trust >/dev/null"
as "'$bin/pg_ctl' -D '$tmp/data' -o '-p $port -k $tmp -c listen_addresses=' -l '$tmp/log' -w start >/dev/null"

psql_() { psql -h "$tmp" -p "$port" -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
psql_ -f "$here/supabase-stub.sql"
for f in "$root"/supabase/migrations/*.sql; do psql_ -f "$f"; done
psql_ -tA -f "$here/tests.sql" 2>&1 | sed -E '/^$/d; s/^psql:[^ ]+ (NOTICE|ERROR):  /\1 /'
exit "${PIPESTATUS[0]}"
