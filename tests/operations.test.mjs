import test from 'node:test'
import assert from 'node:assert/strict'
import { Operations, waits } from '../src/operations'
import { Pressure } from '../src/pressure'
import { Recovery } from '../src/recovery'
import { recoveryView } from '../src/recoveryView'
import { Shift } from '../src/shift'

test('the five PG18 waves distinguish the lock queue, XID wait and three LWLocks', () => {
  const ops = new Operations()
  assert.deepEqual(
    waits.map((w) => w.event),
    [
      'Lock / relation',
      'Lock / transactionid',
      'LWLock / LockManager',
      'LWLock / BufferContent',
      'LWLock / SubtransSLRU',
    ],
  )
  for (const [round, solution] of [1, 0, 2, 0, 1].entries()) {
    const act = (i) => ops.run(0, Number(round >= 2), 'respond', i)
    for (const i of [0, 1, 2].filter((i) => i !== solution)) {
      assert.equal(act(i), 'fail')
      assert.equal(ops.round, round)
      assert.ok(ops.message.length > 30)
    }
    assert.equal(act(solution), ['ok', 'cross', 'ok', 'ok', 'pass'][round])
  }
})

test('vacuum eligibility follows PG18 float4 comparison, including rounding at the cap', () => {
  const ops = new Operations()
  for (const [i, first] of [100051, 500051, 2000051, 100000005].entries()) {
    ops.run(1, 0, 'factor', i)
    assert.equal(ops.trigger, first / 5000)
    assert.equal(ops.run(1, 0, 'tune', -1), i === 1 ? 'cross' : 'fail')
  }
})

test('a full pg_repack needs headroom in this drill and cannot swap through a reader', () => {
  const r = new Recovery(1, 11, true)
  assert.ok(r.act('factor', 1))
  assert.ok(r.act('tune'))
  assert.match(recoveryView(r), /0.6 TiB headroom/)
  assert.equal(r.act('vacuum'), false)
  assert.equal(r.act('run'), false)
  assert.ok(r.act('space'))
  assert.ok(r.act('run'))
  assert.ok(r.act('wait'))
  assert.equal(r.act('swap'), false)
  assert.ok(r.act('retry'))
  assert.ok(r.act('swap'))
  assert.equal(r.recovered, true)
})

test('only one copy rate fits both limits, but both sustainable catch-up rates can win', () => {
  for (const [apply, pending] of [
    [1, 1084],
    [2, 973],
  ]) {
    const r = new Recovery(2, 11, true)
    assert.ok(r.act('prepare'))
    for (const i of [0, 2, 1]) {
      assert.ok(r.act('rate', i))
      assert.equal(r.act('copy'), i === 1)
    }
    assert.equal(r.ops.copy.seconds, 25600)
    assert.equal(r.ops.copy.backlog, 4_000_000)
    assert.equal(r.ops.copy.retained, (25600 * 5000 * 48) / 1024 ** 3)
    assert.match(recoveryView(r), /156.25 MiB\/s in/)
    assert.match(recoveryView(r), /no apply during copy/)
    assert.ok(r.act('apply', apply))
    assert.ok(r.act('drain'))
    assert.ok(r.ops.drain > 0 && r.ops.drain < 86400)
    assert.equal(r.ops.pending, pending)
    assert.equal(r.ops.fenceLabel, apply === 1 ? '≈216.67 ms' : '≈194.44 ms')
    assert.ok(recoveryView(r).includes(r.ops.fenceLabel))
    assert.equal(r.ops.blueSequence, 5_000_000_000 + Math.ceil((25600 + r.ops.drain) * 100))
    assert.ok(r.act('buffer', 800))
    assert.equal(r.act('fence'), false)
    assert.equal(r.ops.loss, pending - 800)
    assert.ok(r.act('buffer', 1200))
    assert.equal(r.act('switch'), false)
    assert.ok(r.act('fence'))
    assert.equal(r.act('switch'), false)
    assert.ok(r.act('sync'))
    assert.ok(r.act('switch'))
    assert.equal(r.recovered, true)
  }
})

test('hard drills use independent evidence and physical-slot feedback for an idle standby', () => {
  const s = new Shift()
  assert.ok(s.respond(1))
  assert.match(s.step.evidence, /idle in transaction/)
  const p = new Pressure('classic', 1, 17)
  assert.match(p.view(), /Separate drill/)
  assert.match(p.current.trace, /Inactive physical slot/)
  assert.match(p.current.hint, /hot_standby_feedback/)
  for (const i of [0, 1, 2]) assert.match(new Pressure('recovery', i, 2).view(), /Separate drill/)
})

test('archive recovery covers every previously queued segment', () => {
  const s = new Shift(3)
  const {
    disasterRecovery: { archive },
    wal,
  } = s.sim.state
  assert.ok(archive.queueSegments > 0)
  const target = archive.archivedThroughLsn + archive.queueSegments * wal.segmentSize
  assert.ok(s.respond(1))
  assert.ok(s.respond(2))
  assert.equal(archive.queueSegments, 0)
  assert.ok(archive.archivedThroughLsn >= target)
})
