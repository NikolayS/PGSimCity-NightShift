import test from 'node:test'
import assert from 'node:assert/strict'
import { Attempt, advice, allowance, guide } from '../src/attempt'
import { campaigns, makeRun } from '../src/missions'
import { Recovery } from '../src/recovery'
import { Shift } from '../src/shift'
import { Scanner } from '../src/scanner'
import { Study } from '../src/study'
import { studyView } from '../src/studyView'
import { Operations } from '../src/operations'

test('every mission has two clues, and only the opening PG19 lesson is ungraded', () => {
  let count = 0
  for (const [key, campaign] of Object.entries(campaigns)) {
    let previous = Infinity
    for (let i = 0; i < campaign.list.length; i++) {
      const a = new Attempt(key, makeRun(key, i))
      assert.equal(a.guided, key === 'pg19' && i === 0)
      assert.equal(a.left, allowance(key, i))
      assert.match(guide(a, false), /Get a hint/)
      assert.ok(advice(key, i, 0).length > 40)
      assert.ok(advice(key, i, 1).length > 40)
      if (!a.guided) {
        assert.ok(a.left >= 2 && a.left <= previous)
        previous = a.left
      }
      count++
    }
  }
  assert.equal(count, 16)
})

test('the guided crossing explains a rejected conversion with no loss of points or relay', () => {
  const r = new Recovery(0, 42, false, true)
  const a = new Attempt('pg19', r)
  r.act('select', 0)
  r.act('toggle', 0)
  for (let i = 0; i < 10; i++) {
    const before = r.misses
    assert.equal(r.act('convert', 19), false)
    assert.match(r.error, /same major/)
    assert.equal(a.protect(before, true), false)
    assert.equal(r.misses, 0)
    assert.equal(a.failed, false)
  }
})

test('relay protects one rejection, chances span both stops, retry restores exactly the prior case score', () => {
  const r = new Recovery(4, 43, false, true)
  r.seconds = 89
  r.misses = 3
  const baseline = r.score
  const a = new Attempt('pg19', r)
  r.act('select', 2)
  assert.equal(a.protect(r.misses, true), false)
  assert.equal(r.act('build'), false)
  assert.equal(a.protect(3, true), true)
  assert.equal(a.left, 2)
  r.act('build')
  assert.equal(a.label, 'Last chance')
  r.act('toggle', 0)
  r.act('toggle', 1)
  r.act('build')
  assert.equal(r.phase, 1)
  assert.equal(r.score, baseline + 75 - 25)
  r.act('select', r.study.schedule.indexOf(1))
  r.act('timeout', 30)
  assert.equal(r.act('rehearse'), false)
  assert.equal(a.failed, true)
  assert.match(r.error, /timeout expired/)
  const next = a.retry()
  assert.equal(next.phase, 0)
  assert.equal(next.score, baseline)
  assert.equal(next.seconds, 89)
  assert.deepEqual(next.study.schedule, r.study.schedule)
  assert.equal(next.study.choice, -1)
  assert.equal(new Attempt('pg19', next).left, 2)
})

test('retry preserves earlier classic reports and keeps single runs separate', () => {
  const r = new Shift(2)
  r.restored = ['pid', 'horizon']
  const a = new Attempt('classic', r)
  r.misses = 3
  assert.equal(a.failed, true)
  const next = a.retry()
  assert.deepEqual(next.restored, ['pid', 'horizon'])
  assert.equal(next.score, 400)
  const single = new Recovery(2, 7, false, false, true)
  single.spoiled = true
  const retry = new Attempt('recovery', single).retry()
  assert.equal(retry.discarded, 1)
  assert.equal(retry.spoiled, false)
  assert.equal(retry.score, 0)
  assert.equal(retry.single, true)
})

test('content coverage ignores cleanup and mapping, and retired rules cannot pass', () => {
  for (let mask = 0; mask < 64; mask++) {
    const s = new Study(3)
    s.flags = mask
    assert.equal(s.coverage, (mask & 1 ? 61 : 0) + (mask & 2 ? 21 : 0) + (mask & 8 ? 7 : 0))
    assert.equal(s.unrelated, (mask & 4 ? 17 : 0) + (mask & 16 ? 6 : 0))
    assert.equal(s.run(1, 0, 'wire', -1), mask === 11 ? 'cross' : 'fail')
  }
})

test('radio exercise handles every signal order, missed calls, a mistag and a free retry', () => {
  for (let seed = 0; seed < 160; seed++) {
    const scan = new Scanner(seed, 736)
    scan.press()
    scan.advance(16)
    assert.equal(scan.state, 'lost')
    scan.press()
    for (let i = 0; i < 5 && scan.state === 'running'; i++) {
      if (['BufferExclusive', 'BufferShared', 'BufferShareExclusive'].includes(scan.name)) {
        scan.press()
        assert.equal(scan.press(), false)
      }
      scan.advance(3)
    }
    assert.equal(scan.state, 'won')
    assert.equal(scan.tags, 3)
  }
  const wrong = new Scanner(2, 736)
  wrong.press()
  wrong.press()
  assert.match(wrong.reason, /pins/)
  assert.equal(wrong.state, 'lost')
})

test('the minimal counter layout depends on both measurements, and rolling out untested work is blocked', () => {
  const winners = new Set()
  for (const seed of [1, 65, 129]) {
    const s = new Study(seed)
    const play = (command, n = -1) => s.run(1, 1, command, n)
    play('select', s.hot)
    play('trace')
    play('select', 0)
    play('test')
    assert.equal(play('deploy'), 'skip')
    for (const i of [1, 2]) {
      play('select', i)
      play('test')
    }
    const winner = s.layouts.findIndex((t) => t.ms <= 25 && t.wal <= 0.4)
    winners.add(winner)
    for (const i of [0, 1, 2])
      if (i !== winner) {
        play('select', i)
        assert.equal(play('deploy'), 'fail')
      }
    play('select', winner)
    assert.equal(play('deploy'), 'pass')
  }
  assert.equal(winners.size, 3)
})

test('the three gate filters return 0 / 0 / 9,999 and a missing plan baseline cannot lose a life', () => {
  const r = new Recovery(2, 42, false, true)
  for (const [i, rows] of [
    [0, '0 rows'],
    [1, '0 rows'],
    [2, '9,999 rows'],
  ]) {
    r.act('query', i)
    assert.ok(r.study.cache.startsWith(rows))
  }
  r.act('release')
  r.act('toggle', 1)
  r.act('explain')
  assert.equal(r.act('plan'), false)
  assert.equal(r.misses, 0)
})

test('dispatch uses the two highest eligible scores across rotating table names, and renders every choice', () => {
  const first = new Set()
  for (let seed = 0; seed < 96; seed++) {
    const s = new Study(seed)
    const rows = s.priority
    const eligible = rows.filter((t) => t.name !== 'audit').sort((a, b) => b.score - a.score)
    first.add(eligible[0].name)
    assert.equal(studyView(s, 3, 0).match(/data-op="select"/g)?.length, 4)
    s.run(
      3,
      0,
      'select',
      rows.findIndex((t) => t.name === 'audit'),
    )
    assert.equal(s.run(3, 0, 'dispatch', -1), 'fail')
    for (let i = 0; i < 2; i++) {
      s.run(3, 0, 'select', eligible[i].index)
      assert.equal(s.run(3, 0, 'dispatch', -1), i ? 'cross' : 'ok')
    }
  }
  assert.equal(first.size, 3)
  for (let i = 0; i < 4; i++) {
    const s = new Study(0)
    s.run(3, 1, 'select', i)
    s.run(3, 1, 'bench', -1)
    assert.equal(s.duration, [160, 120, 80, 80][i])
    assert.equal(s.run(3, 1, 'allocate', -1), i === 2 ? 'pass' : 'fail')
  }
})

test('PG18 vacuum uses strict excess and caps the largest exercise threshold', () => {
  const ops = new Operations()
  ops.run(1, 0, 'factor', 3)
  assert.equal(ops.limit, 100000000)
  assert.ok(ops.trigger > 20000)
  assert.equal(ops.run(1, 0, 'tune', -1), 'fail')
  assert.match(ops.message, /cap/)
})

test('fresh and old snapshots give different answers, and only after a successful swap', () => {
  for (const seed of [4, 5]) {
    const s = new Study(seed)
    const play = (command, n = -1) => s.run(4, 1, command, n)
    assert.equal(play('report', seed % 2), 'skip')
    play('select', s.schedule.indexOf(3))
    play('timeout', 150)
    play('toggle', 1)
    assert.equal(play('rehearse'), 'ok')
    assert.equal(play('report', 1 - (seed % 2)), 'fail')
    assert.equal(play('report', seed % 2), 'pass')
  }
})
