import type { Attempt } from './attempt'
import { Shift } from './shift'
import { puzzle } from './challenge'
import { waits } from './operations'
import { backendPid } from '../upstream/src/world/layout'

// Snapshot readings describe the mission hosts. The separate local WASM
// database never substitutes these strings for the player's SQL results.
export const preflight =
  'pg_createsubscriber -D /data/green -p 5433 -P "host=blue dbname=tickets" -d tickets --dry-run'
export type Operation = { op: 'query' | 'preflight'; n: number }
export type Diagnostic = {
  label: string
  command: string
  output: string
  note: string
  preview?: Operation
  expanded?: string
}
type Field = string | number | boolean
export function aligned(names: string[], rows: Field[][]) {
  const data = rows.map((row) => row.map((x) => (typeof x === 'boolean' ? (x ? 't' : 'f') : String(x))))
  const widths = names.map((s, i) => Math.max(s.length, ...data.map((row) => row[i].length)))
  const line = (row: string[], header = false) =>
    row
      .map((s, i) => {
        const width = widths[i]
        if (header) s = ' '.repeat(Math.floor((width - s.length) / 2)) + s
        return (
          ' ' + (header || typeof rows[0]?.[i] !== 'number' ? s.padEnd(width) : s.padStart(width)) + ' '
        )
      })
      .join('|')
      .trimEnd()
  return [
    line(names, true),
    widths.map((w) => '-'.repeat(w + 2)).join('+'),
    ...data.map((row) => line(row)),
    '(' + rows.length + (rows.length === 1 ? ' row)' : ' rows)'),
  ].join('\n')
}
export function expanded(names: string[], rows: Field[][]) {
  if (!rows.length) return '(0 rows)'
  const w = Math.max(...names.map((s) => s.length))
  return rows
    .map((row, i) => {
      const fields = names.map(
        (name, j) =>
          name.padEnd(w) + ' | ' + (typeof row[j] === 'boolean' ? (row[j] ? 't' : 'f') : String(row[j])),
      )
      const width = Math.max(...fields.map((line) => line.length))
      const tag = '-[ RECORD ' + (i + 1) + ' ]'
      return [
        tag
          .padEnd(Math.max(width, w + 2), '-')
          .split('')
          .map((c, i) => (i === w + 1 && i >= tag.length ? '+' : c))
          .join(''),
        ...fields,
      ].join('\n')
    })
    .join('\n')
}
const cmd = (
  label: string,
  command: string,
  output: string,
  note = '',
  preview?: Operation,
): Diagnostic => ({ label, command, output, note, preview })
const sql = (
  label: string,
  command: string,
  names: string[],
  rows: Field[][],
  note = '',
  preview?: Operation,
) => ({ ...cmd(label, command, aligned(names, rows), note, preview), expanded: expanded(names, rows) })
const one = (label: string, command: string, col: string, value: Field, note = '') =>
  sql(label, command, [col], [[value]], note)
const show = (name: string, value: string, note = '') => one(name, 'SHOW ' + name + ';', name, value, note)
const vers = { 17: '17.12', 18: '18.7', 19: '19.0' }
export function workstation(a: Attempt) {
  const r = a.run,
    i = r.index,
    second = !!r.phase
  let version: 17 | 18 | 19 = 18,
    host = 'primary',
    offline = '',
    standby = false
  const queries: Diagnostic[] = [],
    shell: Diagnostic[] = []
  if (r instanceof Shift) {
    const sim = r.sim.state
    if (i === 0) {
      const edge = sim.locks[0]
      if (edge) {
        const waiter = backendPid(edge.waiter),
          holder = backendPid(edge.holder)
        queries.push(
          one(
            'Blocker',
            'SELECT pg_blocking_pids(' + waiter + ');',
            'pg_blocking_pids',
            '{' + holder + '}',
            'These are blocking backend PIDs. A lock count alone cannot identify the holder.',
          ),
        )
      }
    } else if (i === 1) {
      const table = sim.tables.find((x) => x.def.id === 'sessions')!
      queries.push(
        one(
          'Dead rows',
          "SELECT n_dead_tup FROM pg_stat_user_tables WHERE relname = 'sessions';",
          'n_dead_tup',
          Math.round(table.deadTuples),
          'This is an estimate. Check whether an old snapshot still needs those rows.',
        ),
      )
    } else if (i === 2) {
      queries.push(
        show(
          'work_mem',
          sim.knobs.workMem + 'MB',
          'This session setting is separate from your trial budgets.',
        ),
        show('hash_mem_multiplier', '2'),
      )
    } else if (i === 3) {
      queries.push(
        one(
          'Archive errors',
          'SELECT failed_count FROM pg_stat_archiver;',
          'failed_count',
          sim.disasterRecovery.archive.failedAttempts,
          'This counter can stay high after recovery. Check for new successes too.',
        ),
      )
    } else {
      host = 'standby-b'
      standby = true
      const b = sim.replication.standbys[1]
      queries.push(
        one(
          'Replay paused',
          'SELECT pg_is_wal_replay_paused();',
          'pg_is_wal_replay_paused',
          b.replayPaused,
        ),
        one(
          'Gap in bytes',
          'SELECT pg_wal_lsn_diff(pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn()) AS bytes;',
          'bytes',
          Math.round(b.flushedLsn - b.appliedLsn),
          'This measures received and flushed WAL still awaiting replay.',
        ),
      )
    }
  } else if (r.pg19) {
    const s = r.study
    version = i === 0 && !second ? 18 : 19
    host = i === 0 ? (second ? 'green' : 'blue') : 'lab'
    if (i === 0 && !second) {
      queries.push(
        show(
          'wal_level',
          'logical',
          'Blue can publish logical changes. Check its major version and match the physical standby to this source.',
        ),
        one(
          'System ID',
          'SELECT right(upper(to_hex(system_identifier)), 3) AS suffix FROM pg_control_system();',
          'suffix',
          '7D2',
          'The game displays three hex digits. Compare the full system identifier on an actual cluster.',
        ),
      )
      if (s.matchedSpare && s.flags & 1 && !s.step)
        shell.push(
          cmd(
            'Dry run',
            preflight,
            '',
            'Green passed the rehearsal. It is still a physical standby. Type echo $? to check the exit status.',
            { op: 'preflight', n: -1 },
          ),
        )
      shell.push(
        cmd(
          'Tool version',
          'pg_createsubscriber --version',
          'pg_createsubscriber (PostgreSQL) 18.7',
          'Convert with the same major version as both nodes.',
        ),
      )
      if (s.matchedSpare || s.step)
        shell.push(
          cmd(
            'Green version',
            'cat /data/green/PG_VERSION',
            '18',
            'Green is stopped. Check the data directory from the shell.',
          ),
        )
      if (s.step)
        shell.unshift(
          cmd(
            'Upgrade tool',
            'pg_upgrade --version',
            'pg_upgrade (PostgreSQL) 19.0',
            'For the upgrade, use the new major version’s binary on Green.',
          ),
        )
    } else if (i === 0) {
      queries.push(
        one(
          'Apply enabled',
          'SELECT subenabled FROM pg_subscription;',
          'subenabled',
          s.step !== 2,
          'An enabled subscription alone does not prove it is caught up.',
        ),
      )
      if (s.step === 2)
        queries.unshift(
          sql(
            'Check sequence',
            'SELECT last_value, is_called FROM orders_id_seq;',
            ['last_value', 'is_called'],
            [[s.sync ? s.oldId : s.copiedId, true]],
            'Green uses CACHE 1 and increments by one. Compare the next value with the final imported ID.',
          ),
          one('Last order', 'SELECT max(id) FROM orders;', 'max', s.oldId),
        )
    } else if (i === 1) {
      queries.push(
        sql(
          'Buffer events',
          'SELECT name FROM pg_wait_events WHERE type = \'Buffer\' ORDER BY name COLLATE "C";',
          ['name'],
          [['BufferCleanup'], ['BufferExclusive'], ['BufferShareExclusive'], ['BufferShared']],
          'This catalog lists possible waits. The station samples show which waits actually occurred.',
        ),
      )
    } else if (i === 2 && !second) {
      const parts = ['', ' WHERE id IS NULL', ' WHERE id IS NOT NULL']
      parts.forEach((where, n) =>
        queries.push(
          sql(
            ['Original', 'Only NULL', 'Exclude NULL'][n],
            'SELECT count(*) FROM orders WHERE id NOT IN (SELECT id FROM blocked' + where + ');',
            ['count'],
            [[n === 2 ? 9999 : 0]],
            n === 2
              ? 'One known ticket is excluded. Return to the desk to open the gate.'
              : 'A NULL makes unmatched comparisons unknown. WHERE only keeps true.',
            { op: 'query', n },
          ),
        ),
      )
      queries.push(
        sql('Count NULLs', 'SELECT count(*) - count(id) AS nulls FROM blocked;', ['nulls'], [[1]]),
      )
    } else if (i === 2) {
      queries.push(
        one(
          'Nullable ID',
          "SELECT attnotnull FROM pg_attribute WHERE attrelid = 'blocked'::regclass AND attname = 'id';",
          'attnotnull',
          !!(s.flags & 2),
          'On this lab copy the NOT NULL toggle tests a validated constraint. A clean sample alone cannot guarantee future values.',
        ),
      )
    } else if (i === 3 && !second) {
      queries.push(
        sql(
          'Worker queue',
          "SELECT relname, score, do_vacuum, do_analyze FROM pg_stat_autovacuum_scores WHERE schemaname = 'public' ORDER BY score DESC;",
          ['relname', 'score', 'do_vacuum', 'do_analyze'],
          [...s.priority]
            .sort((x, y) => y.score - x.score)
            .map((x) => [x.name, x.score, x.detail.startsWith('vacuum'), x.detail.startsWith('analyze')]),
          'This is the fixed starting snapshot. Check both work flags before ranking.',
        ),
      )
    } else if (i === 3) {
      queries.push(
        show(
          'autovacuum_max_parallel_workers',
          '0',
          'This is the default before the trials. The cap applies per autovacuum worker.',
        ),
      )
    } else {
      queries.push(
        show(
          'wal_level',
          'replica',
          'This exercise uses the native PG19 rewrite. The final swap still needs ACCESS EXCLUSIVE.',
        ),
        sql(
          'Parent or leaf',
          "SELECT relkind, relispartition FROM pg_class WHERE oid = 'sales_dec'::regclass;",
          ['relkind', 'relispartition'],
          [['r', true]],
          'sales_dec is a table partition. Its partitioned parent has no heap of its own.',
        ),
      )
    }
  } else if (r.rush) {
    const m = r.ops
    if (i === 0) {
      if (m.round === 0)
        queries.push(
          one(
            'Blocked reader',
            'SELECT pg_blocking_pids(94);',
            'pg_blocking_pids',
            '{91}',
            'A waiting DDL command can block later readers.',
          ),
          one('Queued DDL', 'SELECT pg_blocking_pids(91);', 'pg_blocking_pids', '{88}'),
        )
      else if (m.round === 1)
        queries.push(one('XID wait', 'SELECT pg_blocking_pids(53);', 'pg_blocking_pids', '{51}'))
      else if (waits[m.round])
        queries.push(
          sql(
            'LWLock sample',
            "SELECT DISTINCT wait_event FROM pg_stat_activity WHERE wait_event_type = 'LWLock' AND datname = 'tickets';",
            ['wait_event'],
            [[waits[m.round].event.split(' / ')[1]]],
            'A sampled internal wait does not identify a heavyweight lock holder.',
          ),
        )
    } else if (i === 1 && !second)
      queries.push(
        show('autovacuum', 'on'),
        show('autovacuum_vacuum_threshold', '50'),
        one(
          'Table estimate',
          "SELECT reltuples::bigint FROM pg_class WHERE oid = 'orders'::regclass;",
          'reltuples',
          100000000,
        ),
      )
    else if (i === 1)
      queries.push(
        one(
          'Extension',
          "SELECT extname FROM pg_extension WHERE extname = 'pg_repack';",
          'extname',
          'pg_repack',
          'The extension uses a different lock and retry procedure from native PG19 REPACK.',
        ),
      )
    else {
      host = second ? 'green' : 'blue'
      version = second ? 18 : 17
      if (!second && m.migration) queries.push(show('wal_level', 'logical'))
      if (second) queries.push(one('Subscriptions', 'SELECT count(*) FROM pg_subscription;', 'count', 1))
    }
  } else if (i === 0) {
    offline = 'The source disk failed. Inspect the backups from the recovery host.'
    host = 'restore'
    shell.push(
      cmd(
        'Backup tool',
        'pg_verifybackup --version',
        'pg_verifybackup (PostgreSQL) 18.7',
        'Verify both manifests and rehearse recovery on an isolated copy.',
      ),
      cmd('Backups', 'ls -1 /backups', 'A\nB', 'Complete both restore drills at the desk.'),
    )
  } else if (i === 1) {
    host = second ? 'restore' : 'salvage'
    if (second && r.imported)
      queries.push(
        sql(
          'Receipts',
          'SELECT id, cents FROM receipts ORDER BY id;',
          ['id', 'cents'],
          [...r.rows].sort((x, y) => x.id - y.id).map((x) => [x.id, x.cents]),
          'Reconcile against the signed receipts before reopening.',
        ),
      )
    else {
      offline =
        r.reset && !second
          ? 'Clone B is reserved for a logical export. Its data is still suspect.'
          : 'No query session is available. Keep the original sealed.'
      shell.push(
        cmd(
          'Utility version',
          'pg_resetwal --version',
          'pg_resetwal (PostgreSQL) 18.7',
          'Version check only. A reset is a last resort on an isolated copy.',
        ),
      )
    }
  } else {
    host = second ? 'restore' : 'heap-copy'
    if (second)
      queries.push(
        sql(
          'Exported seats',
          'SELECT id, seat FROM passengers ORDER BY id;',
          ['id', 'seat'],
          [...r.extracted].sort((x, y) => x.id - y.id).map((x) => [x.id, x.seat]),
          'Compare only the exported rows with the independent manifest.',
        ),
      )
    else
      queries.push(
        one(
          'Surgery extension',
          "SELECT extname FROM pg_extension WHERE extname = 'pg_surgery';",
          'extname',
          'pg_surgery',
          'This is an isolated copy. The surgery functions can change a page even if a transaction rolls back.',
        ),
      )
  }
  if (!offline)
    queries.push(
      show('server_version', vers[version]),
      one('In recovery', 'SELECT pg_is_in_recovery();', 'pg_is_in_recovery', standby),
      one('Database', 'SELECT current_database();', 'current_database', 'tickets'),
    )
  const shellHost = a.key === 'pg19' && !i && !second ? 'green' : host
  shell.push(
    cmd(
      'Client version',
      'psql --version',
      'psql (PostgreSQL) ' + vers[version],
      'The client version does not establish the server version.',
    ),
    cmd('Host', 'hostname', shellHost),
  )
  return {
    host,
    shellHost,
    gate: r instanceof Shift ? 17 : r.study.gate,
    puzzle: !(r instanceof Shift) && r.pg19 && !second && !r.recovered ? puzzle(r.study, i) : undefined,
    cleanGate: a.key === 'pg19' && i === 2 && second,
    version,
    offline,
    queries,
    shell,
  }
}

export type Workstation = ReturnType<typeof workstation>
export type Pane = 0 | 1
export function lookup(w: Workstation, pane: Pane, line: string) {
  const q = line.trim()
  if (pane === 1) return w.shell.find((d) => d.command === q)
  if (w.offline) return
  // Fold SQL keywords, preserving string literals and quoted identifiers.
  const normalize = (s: string) =>
    s
      .trim()
      .replace(/;$/, '')
      .trim()
      .replace(/'[^']*'|"[^"]*"|[^'"]+/g, (t) =>
        /^['"]/.test(t)
          ? t
          : t
              .toLowerCase()
              .replace(/\s+/g, ' ')
              .replace(/\s*([(),=])\s*/g, '$1'),
      )
  const id = normalize(q)
  if (id === 'select 1') return one('Ping', 'SELECT 1;', '?column?', 1)
  return w.queries.find((d) => normalize(d.command) === id)
}
