import test from 'node:test'
import assert from 'node:assert/strict'
import { Study } from '../src/study'
import { studyView } from '../src/studyView'

test('a free conversion preview stays distinct from the PG19 upgrade and expires when the DDL freeze lapses', () => {
  const s = new Study(0)
  const play = (op, n = -1) => s.run(0, 0, op, n)
  play('select', 0)
  play('toggle', 0)
  const preview = studyView(s, 0, 0)
  assert.match(preview, /wal_level = logical/)
  assert.match(preview, /<pre class="command">pg_createsubscriber [^<]*--dry-run<\/pre>/)
  assert.equal(play('preflight'), 'ok')
  assert.equal(s.dryRun, true)
  play('toggle', 0)
  play('toggle', 0)
  assert.equal(s.dryRun, false)
  assert.equal(play('convert', 18), 'ok')
  assert.match(studyView(s, 0, 0), /pg_upgrade --check --clone/)
})

test('the cutover queue covers every arrival during the rounded-up pause at all three tail sizes', () => {
  for (const [seed, pause, orders] of [
    [0, 195, 20],
    [1, 239, 24],
    [2, 284, 29],
  ]) {
    const s = new Study(seed)
    const play = (op, n = -1) => s.run(0, 1, op, n)
    play('rate', 360)
    play('apply')
    assert.equal(s.fence, pause)
    assert.equal(s.queued, orders)
    assert.match(studyView(s, 0, 1), /100 orders\/s/)
    assert.equal(play('queue', 24), 'ok')
    assert.equal(play('fence'), orders > 24 ? 'fail' : 'ok')
    assert.equal(s.oldId - s.copiedId, 100 * (600 + s.seconds))
  }
})

test('the eight PG19 lab plans match the observed fixture and only the minimal change passes', () => {
  for (let mask = 0; mask < 8; mask++) {
    const s = new Study(0)
    const play = (op, n = -1) => s.run(2, 1, op, n)
    play('explain')
    for (let bit = 0; bit < 3; bit++) if (mask & (1 << bit)) play('toggle', bit)
    play('explain')
    assert.match(s.cache, mask & 2 ? /Hash Anti Join/ : /hashed SubPlan/)
    play('toggle', 0)
    play('toggle', 0)
    assert.equal(play('plan'), 'skip')
    play('explain')
    assert.equal(play('plan'), mask === 0 ? 'skip' : mask === 2 ? 'pass' : 'fail')
  }
})

test('the native swap separates launch, lock acquisition, hold time and snapshot policy', () => {
  for (const conflict of [0, 1, 2, 3]) {
    for (const timeout of [0, 30, 150]) {
      for (let flags = 0; flags < 4; flags++) {
        const s = new Study(42)
        const play = (op, n = -1) => s.run(4, 1, op, n)
        play('select', s.schedule.indexOf(conflict))
        play('timeout', timeout)
        if (flags & 1) play('toggle', 0)
        if (flags & 2) play('toggle', 1)
        const allowed =
          (conflict === 2 && flags === 3 && timeout > 0) ||
          (conflict === 3 && timeout === 150 && !!(flags & 2))
        if (conflict !== 0) {
          const delayed = s.delayedQueries.toLocaleString('en-US')
          assert.ok(studyView(s, 4, 1).includes(delayed + ' queries delayed'))
        }
        assert.equal(play('rehearse'), allowed ? 'ok' : 'fail')
        if (allowed) {
          // A 30 ms lock_timeout can coexist with an 82 ms hold.
          assert.equal(s.queueDelay, conflict === 2 ? 87 : 137)
          assert.equal(s.delayedQueries, s.queueDelay)
          assert.match(studyView(s, 4, 1), /REPACK \(CONCURRENTLY\)/)
        }
      }
    }
  }
})

test('a successful Hard extension swap is followed by an independent native snapshot test', () => {
  for (const seed of [0, 1]) {
    const s = new Study(seed)
    s.finishExtensionSwap()
    assert.match(studyView(s, 4, 1), /pg_repack done · separate native REPACK \(CONCURRENTLY\) test/)
    assert.equal(s.run(4, 1, 'report', seed), 'pass')
    assert.match(s.message, /Extension swap/)
  }
})
