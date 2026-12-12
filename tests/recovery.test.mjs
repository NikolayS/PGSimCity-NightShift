import test from 'node:test'
import assert from 'node:assert/strict'
import { Recovery, reconciled } from '../src/recovery'
import { recoveryView } from '../src/recoveryView'

test('PITR repeat must match the trusted backup and the same cutoff record', () => {
  const r = new Recovery(0, 0)
  for (const copy of [0, 1]) {
    assert.ok(r.act('smoke', copy))
    assert.ok(r.act('verify', copy))
  }
  assert.ok(r.act('take', 1))
  const evidence = r.reports[1].verified
  for (const field of ['manifest', 'target', 'lsn']) {
    const previous = evidence[field]
    evidence[field]++
    assert.equal(r.act('replay'), false)
    assert.equal(r.recovered, false)
    evidence[field] = previous
  }
  assert.ok(r.act('replay'))
})

test('a dry run is non-mutating, specific to the stopped copy and not a consistency test', () => {
  const r = new Recovery(1, 7)
  assert.ok(r.act('restore'))
  assert.ok(r.act('host', 2))
  assert.ok(r.act('dry'))
  assert.equal(r.reset, false)
  assert.match(recoveryView(r), /rewrites pg_control/)
  assert.ok(r.act('host', 1))
  assert.equal(r.reviewed, false)
  assert.equal(r.act('dry'), false)
  assert.equal(r.misses, 0)
  assert.equal(r.act('reset'), false)
  assert.equal(r.act('dump'), false)
  assert.ok(r.act('host', 2))
  assert.equal(r.act('reset'), false)
})

test('reconciliation checks unique IDs and values independently of row order', () => {
  const [a, b] = new Recovery(1, 7).receipts
  assert.ok(reconciled([b, a], [a, b]))
  assert.equal(reconciled([b, a], [a, a]), false)
  assert.equal(reconciled([a, a], [a, b]), false)
  assert.equal(reconciled([a, { ...b, cents: a.cents }], [a, b]), false)
})

test('heap salvage checks actual exported seats against the manifest for every damage placement', () => {
  const placements = new Set()
  for (let seed = 0; seed < 80; seed++) {
    const r = new Recovery(2, seed)
    const a = r.page.findIndex((row) => row.damage === 'visibility')
    const b = r.page.findIndex((row) => row.damage === 'payload')
    placements.add(a + '/' + b)
    assert.ok(r.act('slot', a))
    assert.ok(r.act('freeze'))
    assert.equal(r.act('extract'), false)
    assert.ok(r.act('slot', b))
    assert.ok(r.act('kill'))
    assert.ok(r.act('extract'))
    assert.equal(r.extracted.length, 5)
    assert.ok(r.act('booking', b))
    const original = r.extracted[0].seat
    r.extracted[0].seat = 'wrong seat'
    assert.equal(r.act('validate'), false)
    r.extracted[0].seat = original
    assert.ok(r.act('validate'))
    assert.equal(r.recovered, true)
  }
  assert.equal(placements.size, 30)
})
