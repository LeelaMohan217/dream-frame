#!/usr/bin/env bash
# Applies every migration to a throwaway Postgres cluster and runs the RLS /
# function tests against it as the `authenticated` role, the way the app does.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"

# Debian/Ubuntu keep the server binaries off PATH; elsewhere (macOS, Windows
# Git Bash) they are usually on it. PG_BIN overrides both.
bin="${PG_BIN:-$( (ls -d /usr/lib/postgresql/*/bin 2>/dev/null || true) | sort -V | tail -1)}"
[ -n "$bin" ] || bin="$(dirname "$(command -v initdb 2>/dev/null || echo /missing/initdb)")"
[ -x "$bin/initdb" ] || [ -x "$bin/initdb.exe" ] || { echo "Postgres server binaries not found (set PG_BIN)"; exit 1; }

tmp="$(mktemp -d)"
port=54329
cleanup() { "$bin/pg_ctl" -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT

if [ "$(id -u)" = 0 ]; then
  chown -R postgres "$tmp"; as() { su postgres -s /bin/bash -c "$*"; }
else
  as() { bash -c "$*"; }
fi
as "'$bin/initdb' -D '$tmp/data' -U postgres -A trust -E UTF8 >/dev/null"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    # Native Windows Postgres: loopback TCP instead of a Unix socket.
    host=127.0.0.1
    as "'$bin/pg_ctl' -D '$tmp/data' -o '-p $port -c listen_addresses=127.0.0.1' -l '$tmp/log' -w start >/dev/null" ;;
  *)
    host="$tmp"
    as "'$bin/pg_ctl' -D '$tmp/data' -o '-p $port -k $tmp -c listen_addresses=' -l '$tmp/log' -w start >/dev/null" ;;
esac

psql_() { PGCLIENTENCODING=UTF8 "$bin/psql" -h "$host" -p "$port" -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
psql_ -f "$here/supabase-stub.sql"
for f in "$root"/supabase/migrations/*.sql; do psql_ -f "$f"; done
psql_ -tA -f "$here/tests.sql" 2>&1 | sed -E '/^$/d; s/^psql:[^ ]+ (NOTICE|ERROR):  /\1 /'
exit "${PIPESTATUS[0]}"
