import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRun } from '../src/missions'
import { Attempt } from '../src/attempt'
import { workstation } from '../src/consoleCases'
import { acceptQuery } from '../src/commitQuery'
import { judge, seedPuzzle } from '../src/judge'
import { puzzle } from '../src/challenge'
const pkg = '@electric-sql/pglite'
const { PGlite } = await import(pkg)
const db = await PGlite.create()
const queries = [
  "SELECT slot FROM spares WHERE physical AND system_id='7D2' AND major=18",
  "SELECT name FROM pg_wait_events WHERE type='Buffer' AND name <> 'BufferCleanup'",
  'SELECT o.id FROM orders o WHERE NOT EXISTS (SELECT 1 FROM blocked b WHERE b.id=o.id)',
  'SELECT relname FROM worker_queue WHERE do_vacuum OR do_analyze ORDER BY score DESC LIMIT 2',
  'SELECT rate FROM rewrite_windows WHERE rate*seconds<=104000000 AND rate*seconds*512<=30::bigint*1024*1024*1024',
]
async function reset(p) {
  await db.exec('DROP TABLE IF EXISTS orders, blocked, spares,worker_queue,rewrite_windows')
  if (p.kind === 'train') {
    await db.exec(
      'CREATE TABLE orders(id bigint primary key,cents int); INSERT INTO orders SELECT i,500 FROM generate_series(10,10009) i; CREATE TABLE blocked(id bigint)',
    )
    await db.query('INSERT INTO blocked VALUES($1),(NULL)', [p.gate])
  }
  await seedPuzzle(db, p)
}
test('all five PG19 SQL routes run on a real PostgreSQL WASM database and stage exactly the corresponding decision', async () => {
  for (const [i, sql] of queries.entries()) {
    const run = makeRun('pg19', i)
    const p = workstation(new Attempt('pg19', run)).puzzle
    await reset(p)
    const result = await judge(db, p, sql)
    assert.equal(result.verified, p.kind, result.stderr)
    assert.equal(run.score, 0)
    assert.ok(!acceptQuery(run, i === 2 ? 'spare' : 'train'))
    assert.ok(acceptQuery(run, result.verified))
    if (i === 0) assert.equal(run.study.matchedSpare, true)
    else if (i === 4) {
      assert.equal(run.study.mutations, 26000)
      assert.equal(run.study.flags, 0)
    } else {
      assert.equal(run.phase, 1)
      assert.equal(run.score, 75)
      assert.ok(!acceptQuery(run, result.verified))
    }
    assert.equal(run.misses, 0)
  }
})
test('full-set and aggregate solutions survive distinct and duplicate bans, unknowns, empty and full exclusions', async () => {
  const p = { kind: 'train', gate: 24 }
  for (const q of [
    'SELECT count(*) FROM orders WHERE id NOT IN (SELECT id FROM blocked WHERE id IS NOT NULL);',
    'WITH b AS (SELECT id FROM blocked) SELECT o.id FROM orders o LEFT JOIN b USING (id) WHERE b.id IS NULL',
    'SELECT id FROM orders EXCEPT SELECT id FROM blocked',
    'SELECT count(*) FROM orders o WHERE NOT EXISTS (SELECT FROM blocked b WHERE b.id=o.id)',
  ]) {
    await reset(p)
    const answer = await judge(db, p, q)
    assert.equal(answer.verified, 'train', answer.stderr)
  }
})
test('tests catch the right row count with the wrong IDs, hardcoded values, accidental duplicates, extra columns and wrong ordering', async () => {
  const p = { kind: 'train', gate: 24 }
  for (const q of [
    'select 9999',
    'select count(*) from orders where id<>24',
    'select 99 from orders limit 9999',
    'select id from orders where id<>42',
    'select id,cents from orders',
    'select count(*) from orders where id not in (select id from blocked)',
  ]) {
    await reset(p)
    assert.equal((await judge(db, p, q)).code, 1, q)
  }
  const work = puzzle(makeRun('pg19', 3).study, 3)
  await reset(work)
  assert.equal(
    (await judge(db, work, 'select relname from worker_queue order by score desc limit 2')).code,
    1,
  )
})
test('only a single read-only statement is accepted and the verifier rolls back after errors', async () => {
  const p = { kind: 'train', gate: 24 }
  await reset(p)
  await assert.rejects(judge(db, p, 'select 9999;select 1'), /multiple commands/)
  await assert.rejects(judge(db, p, 'delete from blocked returning id'), /read-only/)
  assert.equal((await db.query('select count(*)::int as total from blocked')).rows[0].total, 2)
  await db.close()
})
