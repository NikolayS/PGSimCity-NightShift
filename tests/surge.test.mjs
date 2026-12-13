import test from 'node:test'
import assert from 'node:assert/strict'
import { Recovery } from '../src/recovery'
import { Surge } from '../src/surge'

function clear(run) {
  run.press()
  for (let i = 0; i < 3; i++) {
    assert.equal(run.wave, i)
    const lead = run.onset + 12
    run.advance(lead / run.speed)
    assert.ok(run.high)
    assert.ok(run.press())
    assert.equal(run.press(), false)
    run.advance((run.interval - lead) / run.speed)
  }
  assert.equal(run.state, 'won')
  assert.equal(run.apply, 360)
  assert.equal(run.backlog, run.tail)
  assert.equal(run.elapsed, 600)
}
test('field rehearsal is deterministic and solvable at all initial lag and tail sizes', () => {
  for (let i = 0; i < 165; i++) clear(new Recovery(0, i, false, true).study.surge)
})
test('a late final reserve cannot inflate throughput at the write fence', () => {
  const run = new Surge(45, 93, 16)
  run.press()
  for (const delay of [0, 0, 30]) {
    const start = run.onset + delay
    run.advance(start / run.speed)
    assert.ok(run.press())
    assert.equal(run.left, Math.min(run.duration, run.interval - start))
    run.advance((run.interval - start) / run.speed)
    assert.equal(run.left, 0)
  }
  assert.equal(run.peak, 9000)
  assert.equal(run.state, 'won')
  assert.equal(run.apply, 360)
})
test('growth is measured from the low watermark and a mistimed reserve can be retried', () => {
  const run = new Surge(27, 96, 48)
  run.press()
  run.advance(1)
  assert.equal(run.backlog, 96 * 1024 - 25 * 270)
  run.advance(20)
  assert.equal(run.state, 'lost')
  assert.ok(run.peak > run.limit)
  run.press()
  run.press()
  run.advance(20)
  assert.equal(run.state, 'lost')
  clear(run)
})
test('using a field result requires a passed run and the same write fence and sequence checks', () => {
  const r = new Recovery(0, 41, false, true)
  r.act(
    'select',
    r.study.targets.findIndex((n) => n.endsWith('7D2')),
  )
  r.act('toggle', 0)
  r.act('convert', 18)
  r.act('toggle', 1)
  r.act('toggle', 2)
  r.act('upgrade')
  assert.equal(r.act('acceptRun'), false)
  clear(r.study.surge)
  assert.ok(r.act('acceptRun'))
  assert.equal(r.study.rate, 360)
  assert.equal(r.act('acceptRun'), false)
  assert.equal(r.study.oldId - r.study.copiedId, 120_000)
  assert.ok(r.act('queue', 32))
  assert.ok(r.act('fence'))
  assert.equal(r.act('route'), false)
  assert.ok(r.act('sync'))
  assert.ok(r.act('route'))
  assert.ok(r.recovered)
})
