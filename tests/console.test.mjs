import test from 'node:test'
import assert from 'node:assert/strict'
import { Attempt } from '../src/attempt'
import { campaigns, makeRun } from '../src/missions'
import { workstation, lookup, aligned, expanded, preflight } from '../src/consoleCases'

test('all 32 stops provide a check without changing scores or exposing a command executor', () => {
  let stations = 0
  for (const [key, group] of Object.entries(campaigns))
    for (const [index] of group.list.entries())
      for (const phase of [0, 1]) {
        const r = makeRun(key, index)
        r.phase = phase
        const score = r.score
        const w = workstation(new Attempt(key, r))
        assert.ok(w.shell.length)
        assert.ok(w.queries.length || w.offline)
        assert.ok((w.offline ? w.shell : w.queries).some((d) => !d.preview))
        for (const [pane, tasks] of [w.queries, w.shell].entries())
          for (const d of tasks) {
            assert.equal(lookup(w, pane, d.command), d)
            assert.doesNotMatch(d.output, /NaN|undefined|Infinity/)
            assert.equal(lookup(w, pane, d.command + '; SELECT 2;'), undefined)
          }
        assert.equal(r.score, score)
        stations++
      }
  assert.equal(stations, 32)
})
test('Blue and Green stay distinct. Only the matching, frozen standby unlocks the command', () => {
  const r = makeRun('pg19', 0),
    a = new Attempt('pg19', r)
  let w = workstation(a)
  assert.equal(w.host, 'blue')
  assert.equal(w.shellHost, 'green')
  assert.match(lookup(w, 0, ' show   WAL_LEVEL ;').output, /logical/)
  assert.match(lookup(w, 0, 'select pg_is_in_recovery ( );').output, /\bf\b/)
  assert.equal(lookup(w, 1, preflight), undefined)
  r.act(
    'select',
    r.study.targets.findIndex((x) => x.endsWith('7D2')),
  )
  assert.equal(lookup(workstation(a), 1, preflight), undefined)
  r.act('toggle', 0)
  w = workstation(a)
  assert.equal(lookup(w, 0, preflight), undefined)
  assert.equal(lookup(w, 1, preflight).preview.op, 'preflight')
  assert.equal(lookup(w, 1, preflight.replace(' --dry-run', '')), undefined)
  assert.equal(r.study.dryRun, false)
  r.act('convert', 18)
  assert.equal(lookup(workstation(a), 1, preflight), undefined)
})
test('the Green sequence reading follows the last marker and sequence transfer', () => {
  const r = makeRun('pg19', 0)
  r.phase = 1
  r.study.rate = 360
  r.study.step = 2
  const q = () =>
    lookup(workstation(new Attempt('pg19', r)), 0, 'SELECT last_value, is_called FROM orders_id_seq;')
      .output
  assert.ok(q().includes(String(r.study.copiedId)))
  assert.ok(!q().includes(String(r.study.oldId)))
  r.study.sync = true
  assert.ok(q().includes(String(r.study.oldId)))
})
test('the passenger filter commands share the three exercise previews', () => {
  const r = makeRun('pg19', 2),
    w = workstation(new Attempt('pg19', r))
  for (const [n, task] of w.queries.slice(0, 3).entries()) {
    assert.deepEqual(task.preview, { op: 'query', n })
    assert.ok(r.act(task.preview.op, n))
    assert.equal(r.study.choice, n)
    assert.match(task.output, n === 2 ? /9999/ : /\b0\b/)
  }
  assert.ok(r.act('release'))
  assert.equal(r.phase, 1)
})
test('offline recovery does not report a working session', () => {
  for (const index of [0, 1]) {
    const w = workstation(new Attempt('recovery', makeRun('recovery', index)))
    assert.ok(w.offline)
    assert.equal(lookup(w, 0, 'SELECT 1;'), undefined)
    assert.match(w.shell[0].command, /--version$/)
  }
})
test('psql tables preserve booleans, framing and row count', () => {
  assert.equal(aligned(['count'], [[9999]]), ' count\n-------\n  9999\n(1 row)')
  assert.equal(
    aligned(
      ['id', 'ok'],
      [
        [1, true],
        [2, false],
      ],
    ),
    ' id | ok\n----+----\n  1 | t\n  2 | f\n(2 rows)',
  )
  assert.match(expanded(['name', 'n'], [['orders', 100]]), /name \| orders\nn    \| 100/)
})
