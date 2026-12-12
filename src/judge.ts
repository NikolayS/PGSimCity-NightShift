import type { PGlite } from '@electric-sql/pglite'
import { contentEvents, type Puzzle } from './challenge'
import type { Reply } from './lab'

// Only exercise tables are created here. Player text is always passed
// separately to db.query as a single, parameterless prepared statement.
export async function seedPuzzle(db: PGlite, p?: Puzzle) {
  if (p?.kind === 'spare') {
    await db.exec(
      'CREATE TABLE spares(slot integer PRIMARY KEY, major integer, system_id text, physical boolean)',
    )
    for (const row of p.slots) await db.query('INSERT INTO spares VALUES ($1,$2,$3,$4)', row)
  }
  if (p?.kind === 'priority') {
    await db.exec(
      'CREATE TABLE worker_queue(relname text PRIMARY KEY, score numeric, do_vacuum boolean, do_analyze boolean)',
    )
    for (const row of p.work) await db.query('INSERT INTO worker_queue VALUES ($1,$2,$3,$4)', row)
  }
  if (p?.kind === 'rewrite') {
    await db.exec('CREATE TABLE rewrite_windows(rate bigint PRIMARY KEY, seconds integer)')
    for (const x of p.rates) await db.query('INSERT INTO rewrite_windows VALUES ($1,1200)', [x])
  }
}
type Trial = { name: string; sql?: string; expected: (number | string)[]; advice: string }
const range = (n: number, first: number) => Array.from({ length: n }, (_, i) => first + i)

function trials(p: Puzzle): Trial[] {
  switch (p.kind) {
    case 'train': {
      const advice =
        'Keep orders with no matching known ID. Look at TABLE blocked; and remember what NULL does to NOT IN.'
      return [
        { name: 'Night service', expected: range(10000, 10).filter((x) => x !== p.gate), advice },
        {
          name: 'Multiple bans',
          sql: 'TRUNCATE orders, blocked; INSERT INTO orders(id,cents) SELECT n,500 FROM generate_series(51,69) n; INSERT INTO blocked VALUES (55),(55),(51),(NULL),(401);',
          expected: range(19, 51).filter((x) => x !== 55 && x !== 51),
          advice: 'Some IDs repeat. One ban is for a different train. Count the passengers, not the bans.',
        },
        {
          name: 'No bans',
          sql: 'TRUNCATE blocked;',
          expected: range(19, 51),
          advice: 'An empty exclusion list should let every ticket through.',
        },
        {
          name: 'Only unknowns',
          sql: 'INSERT INTO blocked VALUES (NULL),(NULL);',
          expected: range(19, 51),
          advice: 'Unknown IDs match no ticket under this policy.',
        },
        {
          name: 'Sold out, all blocked',
          sql: 'TRUNCATE blocked; INSERT INTO blocked SELECT id FROM orders;',
          expected: [],
          advice: 'No passengers should pass when every ticket is blocked.',
        },
      ]
    }
    case 'pager':
      return [
        {
          name: 'PG19 catalog',
          expected: contentEvents,
          advice:
            'Select exactly the three content modes. Cleanup waits for other pins, and mapping belongs to LWLock.',
        },
      ]
    case 'priority': {
      const advice = 'Check both eligibility flags before sorting. Skip tables with neither flag set.'
      return [
        {
          name: 'Shift queue',
          expected: p.work
            .filter(([, , v, a]) => v || a)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 2)
            .map((r) => r[0]),
          advice,
        },
        {
          name: 'Next database',
          sql: "TRUNCATE worker_queue; INSERT INTO worker_queue VALUES ('logs',2,true,true),('stats',5,false,true),('fares',9,false,false),('orders',3,true,false);",
          expected: ['stats', 'orders'],
          advice,
        },
      ]
    }
    case 'spare': {
      const advice =
        'Match PG18, physical replication and the system ID. A version match alone is insufficient.'
      const slot = p.slots.find(([_, v, id, physical]) => physical && v === 18 && id === '7D2')![0]
      const sql =
        "TRUNCATE spares; INSERT INTO spares VALUES (1,18,'7D2',false),(2,19,'7D2',true),(3,18,'A12',true),(4,18,'7D2',true);"
      return [
        { name: 'Blue', expected: [slot], advice },
        { name: 'New inventory', sql, expected: [4], advice },
      ]
    }
    case 'rewrite': {
      const advice = 'Test both rate × seconds and the byte budget. GiB uses 1,073,741,824 bytes.'
      return [
        { name: 'Storage yard', expected: [26000], advice },
        {
          name: 'Different windows',
          sql: 'TRUNCATE rewrite_windows; INSERT INTO rewrite_windows VALUES (19000,3700),(46000,900),(75000,1900);',
          expected: [46000],
          advice,
        },
      ]
    }
  }
}
function mismatch(p: Puzzle, trial: Trial, rows: unknown[][], columns: number, mode: 'count' | 'list') {
  const expected = trial.expected.map(String)
  if (columns !== 1) return 'Return just one column. You sent ' + columns + '.'
  if (mode === 'count') {
    const n = rows[0]?.[0]
    if (rows.length !== 1 || String(n) !== String(expected.length))
      return (
        'Expected ' +
        expected.length.toLocaleString('en-US') +
        ' admitted. Got ' +
        (rows.length === 1 ? String(n).slice(0, 50) : rows.length + ' rows') +
        '.'
      )
    return ''
  }
  const actual = rows.map((row) => String(row[0]))
  if (actual.length !== expected.length)
    return (
      'Expected ' +
      expected.length.toLocaleString('en-US') +
      ' rows. Got ' +
      actual.length.toLocaleString('en-US') +
      '.'
    )
  if (p.kind === 'priority')
    return actual.every((r, i) => r === expected[i])
      ? ''
      : 'The worker would visit a different table at position ' +
          (1 + actual.findIndex((r, i) => r !== expected[i])) +
          '.'
  const missing = new Set(expected)
  for (const id of actual)
    if (!missing.delete(id))
      return 'Unexpected or repeated ' + (p.kind === 'train' ? 'ticket ' : 'value ') + id.slice(0, 50) + '.'
  return ''
}

// A verifier has its own fresh in-memory cluster. Roll back after each
// example. The player's working tables and transaction stay untouched.
export async function judge(db: PGlite, p: Puzzle, line: string): Promise<Reply> {
  const progress: string[] = []
  let mode: 'count' | 'list' | undefined
  const cases = trials(p)
  for (const trial of cases) {
    if (trial.sql) await db.exec(trial.sql)
    await db.exec('BEGIN READ ONLY')
    try {
      const r = await db.query<unknown[]>(line, [], { rowMode: 'array' })
      if (r.command !== 'SELECT') throw Error('Use a single SELECT or WITH query to return your answer.')
      mode ??= p.kind === 'train' && r.rows.length === 1 ? 'count' : 'list'
      const error = mismatch(p, trial, r.rows, r.fields.length, mode)
      if (error)
        return {
          code: 1,
          output: progress.join('\n'),
          stderr: '× ' + trial.name + ' · ' + error + '\n' + trial.advice,
        }
      const count = trial.expected.length
      progress.push(
        '✓ ' +
          trial.name +
          '   ' +
          (p.kind === 'train' ? count.toLocaleString('en-US') + ' admitted' : trial.expected.join(' → ')),
      )
    } finally {
      await db.exec('ROLLBACK')
    }
  }
  return { code: 0, output: progress.join('\n'), verified: p.kind }
}
