import test from 'node:test'
import assert from 'node:assert/strict'
import { Recovery, reconciled } from '../src/recovery'
import { Climb, deckY } from '../src/climb'

const study = (job, seed = 42) => new Recovery(job, seed, false, true)
function replay(r, ...actions) {
  for (const command of actions) {
    const [name, n] = command.split(':')
    assert.ok(r.act(name, n === undefined ? -1 : Number(n)), command + ' failed · ' + r.error)
  }
}
test('PG19 campaign keeps a single writer and handles every backlog and queue bracket', () => {
  for (let seed = 0; seed < 150; seed++) {
    const r = study(0, seed)
    assert.equal(r.act('upgrade'), false)
    replay(r, 'select:' + r.study.targets.findIndex((x) => x.endsWith('7D2')), 'toggle:0')
    assert.equal(r.act('convert', 19), false)
    replay(r, 'convert:18', 'toggle:1', 'toggle:2', 'upgrade', 'rate:160')
    assert.equal(r.act('apply'), false)
    replay(r, 'rate:360', 'apply', 'queue:6000')
    assert.equal(r.act('fence'), false)
    replay(r, 'queue:15000', 'fence')
    assert.equal(r.act('refresh'), false)
    assert.equal(r.act('route'), false)
    replay(r, 'sync', 'route')
    assert.equal(r.recovered, true)
    assert.equal(r.act('route'), false)
  }
})
test('PG19 NOT IN needs an observed baseline and a non-null proof', () => {
  const r = study(2)
  replay(r, 'query:0')
  assert.equal(r.act('release'), false)
  replay(r, 'query:2', 'release', 'toggle:1', 'explain')
  assert.equal(r.act('plan'), false)
  replay(r, 'toggle:1', 'explain', 'toggle:1', 'explain', 'plan')
  assert.equal(r.recovered, true)
})
test('native REPACK rejects excessive mutations, insufficient space, long waits, and stale snapshots', () => {
  for (let seed = 0; seed < 64; seed++) {
    const r = study(4, seed)
    replay(r, 'toggle:0', 'toggle:1', 'select:0')
    assert.equal(r.act('build'), false)
    assert.match(r.error, /104 million/)
    replay(r, 'select:1')
    assert.equal(r.act('build'), false)
    assert.match(r.error, /spool/)
    replay(r, 'select:2', 'build', 'toggle:1', 'timeout:150')
    for (const k of [0, 1, 2]) {
      replay(r, 'select:' + r.study.schedule.indexOf(k))
      assert.equal(r.act('rehearse'), false)
      assert.match(r.error, [/wraparound/, /timeout/, /snapshot/][k])
    }
    replay(r, 'toggle:0', 'rehearse')
    assert.equal(r.recovered, false)
    assert.equal(r.act('report', 2), false)
    replay(r, 'report:' + (seed % 2))
    assert.equal(r.recovered, true)
  }
})
test('Rush Hour rejects a queue overflow and early cutover', () => {
  const r = new Recovery(2, 1, true)
  replay(r, 'prepare', 'rate:0')
  assert.equal(r.act('copy'), false)
  replay(r, 'rate:2')
  assert.equal(r.act('copy'), false)
  replay(r, 'rate:1', 'copy', 'apply:0')
  assert.equal(r.act('drain'), false)
  replay(r, 'apply:2', 'drain', 'buffer:2000')
  assert.equal(r.act('fence'), false)
  replay(r, 'buffer:12000', 'fence')
  assert.equal(r.act('switch'), false)
  replay(r, 'sync', 'switch')
  assert.equal(r.recovered, true)
})
test('both smoke restores pass but only one manifest survives', () => {
  const r = new Recovery(0, 1)
  replay(r, 'smoke:0', 'smoke:1', 'verify:0', 'verify:1')
  assert.ok(r.reports.every((x) => x.smoke.pass))
  assert.equal(r.act('take', 1), false)
  replay(r, 'take:0', 'replay')
  assert.equal(r.recovered, true)
})
test('WAL salvage requires an offline matched clone, dry run and independent reconciliation', () => {
  const r = new Recovery(1, 99)
  replay(r, 'restore', 'host:0')
  assert.equal(r.act('dry'), false)
  replay(r, 'host:1')
  assert.equal(r.act('dry'), false)
  assert.equal(r.misses, 0)
  assert.equal(r.freePreview, true)
  replay(r, 'host:2')
  assert.equal(r.act('reset'), false)
  replay(r, 'dry', 'reset')
  assert.equal(r.act('open'), false)
  replay(r, 'dump', 'rebuild')
  assert.equal(reconciled(r.rows, r.receipts), false)
  replay(r, 'receipt:' + r.rows.findIndex((row, i) => row.cents !== r.receipts[i].cents), 'audit')
  assert.ok(reconciled(r.rows, r.receipts))
})
test('blind surgery spoils a clone, never the manifest', () => {
  const r = new Recovery(2, 351)
  const a = r.page.findIndex((x) => x.damage === 'visibility'),
    b = r.page.findIndex((x) => x.damage === 'payload')
  replay(r, 'slot:' + a)
  assert.equal(r.act('kill'), false)
  assert.ok(r.spoiled)
  assert.equal(r.act('extract'), false)
  replay(r, 'discard', 'slot:' + b, 'kill', 'slot:' + a, 'freeze', 'extract', 'booking:' + a)
  assert.equal(r.act('validate'), false)
  replay(r, 'booking:' + b, 'validate')
  assert.equal(r.recovered, true)
  assert.equal(r.discarded, 1)
})
test('both gold ladders reach the deck, keep the player on it and return to street level', () => {
  for (const dir of [-1, 1]) {
    const climb = new Climb(),
      p = { x: 0, z: -146, floor: 0, height: 0, velocity: 0 }
    assert.equal(climb.start(p), false)
    p.x = dir * 8.84
    assert.ok(climb.start(p))
    const tick = () => climb.tick(p, p.x, p.z, 0.02, false, () => 0)
    for (let i = 0; i < 130; i++) tick()
    assert.equal(p.floor, deckY)
    climb.tick(p, 0, -100, 0.02, false, () => 0)
    assert.equal(climb.prompt(p), 3)
    assert.ok(p.z < -144)
    for (let i = 0; i < 220; i++) climb.tick(p, p.x, p.z, 0.02, true, () => 0)
    assert.equal(climb.onDeck, false)
    assert.equal(p.floor, 0)
  }
})
