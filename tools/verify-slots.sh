#!/bin/bash
# PostgreSQL 18 integration checks for all five Original Shift incidents.
# Both servers and both slots are created solely for this run.
set -euo pipefail
export LC_ALL=C PGCONNECT_TIMEOUT=5
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGSYSCONFDIR PGOPTIONS PGTARGETSESSIONATTRS PGDATA
bin=${PG18_BIN:-/opt/homebrew/opt/postgresql@18/bin}
"$bin/postgres" -V | grep 'PostgreSQL) 18\.'
work=$(mktemp -d /tmp/cityslots.XXXXXXXX)
export PGHOST="$work" PGUSER="$(id -un)" PGDATABASE=postgres PGPORT=59182
cleanup() {
  for node in standby primary; do
    if test -f "$work/$node/postmaster.pid"; then
      "$bin/pg_ctl" -D "$work/$node" -m fast -w -t 15 stop
    fi
  done
  if [[ "$work" = /tmp/cityslots.???????? ]]; then rm -rf -- "$work"; fi
}
trap cleanup EXIT
sql() { "$bin/psql" -X -qAt -v ON_ERROR_STOP=1 -c "$1"; }
await_result() {
  for attempt in {1..60}; do
    if test "$(sql "$1")" = t; then return; fi
    sleep 0.2
  done
  echo "Timed out waiting for $1" >&2
  return 1
}
"$bin/initdb" -D "$work/primary" --locale=C -E UTF8 --auth-local=trust --auth-host=reject --no-sync >/dev/null
printf "\nlisten_addresses=''\nunix_socket_directories='%s'\nwal_level=logical\n" "$work" >> "$work/primary/postgresql.conf"
mkdir "$work/archive"
# Return failure until a file in this private directory opens the test archive.
cat >>"$work/primary/postgresql.conf" <<CONFIG
max_prepared_transactions = 2
archive_mode = on
archive_command = 'test -f "$work/accept" && (cmp -s "%p" "$work/archive/%f" || (test ! -f "$work/archive/%f" && cp "%p" "$work/archive/%f"))'
CONFIG
"$bin/pg_ctl" -D "$work/primary" -o "-p $PGPORT" -l "$work/primary.log" -w -t 15 start
sql "CREATE TABLE sessions(id int) WITH (autovacuum_enabled=false); INSERT INTO sessions VALUES (12)"
# A prepared transaction appears as PID zero in the blocked session's array.
sql "BEGIN; LOCK TABLE sessions IN ACCESS EXCLUSIVE MODE; PREPARE TRANSACTION 'city_checkout'"
PGAPPNAME=checkout sql "SET statement_timeout='20s'; SELECT id FROM sessions" >"$work/customer" &
customer=$!
await_result "SELECT 0=ANY(pg_blocking_pids(pid)) FROM pg_stat_activity WHERE application_name='checkout'"
test "$(sql "SELECT count(*) FROM pg_prepared_xacts WHERE gid='city_checkout'")" = 1
sql "ROLLBACK PREPARED 'city_checkout'"
wait "$customer"
grep -qx 12 "$work/customer"
echo 'Prepared blocker reported as PID zero. Checkout resumed.'

# Force one serial spill on an isolated workload. Check transaction scope, not
# exact spill sizes, which vary by build and data distribution.
sql "CREATE TABLE sort_lab AS SELECT i,md5(i::text) AS label FROM generate_series(1,50000) i"
prior=$(sql 'SELECT temp_bytes FROM pg_stat_database WHERE datname=current_database()')
sql "SET work_mem='8MB'; BEGIN; SET LOCAL work_mem='64kB'; SET LOCAL max_parallel_workers_per_gather=0; EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF) SELECT * FROM sort_lab ORDER BY label; COMMIT; SHOW work_mem" >"$work/sort"
grep 'Sort Method: external merge' "$work/sort"
grep -qx '8MB' "$work/sort"
await_result "SELECT temp_bytes > $prior FROM pg_stat_database WHERE datname=current_database()"
echo 'Temp bytes advanced. SET LOCAL expired at commit.'

# Confirm a completed segment remains pending after archive failure.
segment=$(sql 'SELECT pg_walfile_name(pg_current_wal_insert_lsn())')
sql 'SELECT pg_switch_wal()' >/dev/null
await_result 'SELECT failed_count>0 FROM pg_stat_archiver'
test -f "$work/primary/pg_wal/archive_status/$segment.ready"
failures=$(sql 'SELECT failed_count FROM pg_stat_archiver')
touch "$work/accept"
sql "INSERT INTO sort_lab VALUES(0,'retry'); SELECT pg_switch_wal()" >/dev/null
await_result "SELECT archived_count>0 AND failed_count >= $failures FROM pg_stat_archiver"
for attempt in {1..100}; do
  if test -f "$work/primary/pg_wal/archive_status/$segment.done"; then break; fi
  sleep .1
done
test -f "$work/primary/pg_wal/archive_status/$segment.done"
cmp "$work/primary/pg_wal/$segment" "$work/archive/$segment"
echo 'Archive retry copied the same segment. Earlier failures still counted.'

sql "SELECT slot_name FROM pg_create_logical_replication_slot('city_logical', 'pgoutput')"
"$bin/pg_basebackup" -D "$work/standby" -R -C -S city_physical --checkpoint=fast --no-sync
"$bin/pg_ctl" -D "$work/standby" -o "-p 59183 -c hot_standby_feedback=on -c wal_receiver_status_interval=1s" -l "$work/standby.log" -w -t 15 start
await_result "SELECT active AND xmin IS NOT NULL FROM pg_replication_slots WHERE slot_name='city_physical'"
# Distinguish a locally flushed backlog from transport. Hold replay, send one
# marker, and wait until the receiver has flushed past the old replay LSN.
replica() { PGPORT=59183 sql "$1"; }
replica 'SELECT pg_wal_replay_pause()'
for attempt in {1..100}; do
  if test "$(replica 'SELECT pg_get_wal_replay_pause_state()')" = paused; then break; fi
  sleep .1
done
test "$(replica 'SELECT pg_get_wal_replay_pause_state()')" = paused
sql "INSERT INTO sort_lab VALUES(-1,'marker')"
lsn=$(sql 'SELECT pg_current_wal_flush_lsn()')
for attempt in {1..100}; do
  if test "$(replica "SELECT pg_last_wal_receive_lsn()>='$lsn'::pg_lsn")" = t; then break; fi
  sleep .1
done
test "$(replica "SELECT pg_last_wal_receive_lsn()>='$lsn'::pg_lsn AND pg_last_wal_replay_lsn()<'$lsn'::pg_lsn")" = t
test "$(replica 'SELECT count(*) FROM sort_lab WHERE i=-1')" = 0
replica 'SELECT pg_wal_replay_resume()'
for attempt in {1..100}; do
  if test "$(replica "SELECT pg_last_wal_replay_lsn()>='$lsn'::pg_lsn")" = t; then break; fi
  sleep .1
done
test "$(replica 'SELECT count(*) FROM sort_lab WHERE i=-1')" = 1
echo 'Marker arrived and flushed before replay. Visible only after replay.'
# Simulate a lost standby connection. Keep the logical slot as a control.
"$bin/pg_ctl" -D "$work/standby" -m immediate -w -t 15 stop
await_result "SELECT NOT active FROM pg_replication_slots WHERE slot_name='city_physical'"
sql "SELECT slot_name, active, xmin, catalog_xmin FROM pg_replication_slots ORDER BY 1"
test "$(sql "SELECT NOT active AND xmin IS NULL AND catalog_xmin IS NOT NULL FROM pg_replication_slots WHERE slot_name='city_logical'")" = t
test "$(sql "SELECT xmin IS NOT NULL FROM pg_replication_slots WHERE slot_name='city_physical'")" = t
# Only the physical slot should keep a deleted user tuple from being removed.
sql 'DELETE FROM sessions'
sql 'VACUUM (VERBOSE, DISABLE_PAGE_SKIPPING) sessions' >"$work/pinned.log" 2>&1
grep '1 are dead but not yet removable' "$work/pinned.log"
# This standby is disposable and will never need to reconnect.
sql "SELECT pg_drop_replication_slot('city_physical')"
sql 'VACUUM (VERBOSE, DISABLE_PAGE_SKIPPING) sessions' >"$work/released.log" 2>&1
grep 'tuples: 1 removed' "$work/released.log"
test "$(sql "SELECT xmin IS NULL AND catalog_xmin IS NOT NULL FROM pg_replication_slots WHERE slot_name='city_logical'")" = t
