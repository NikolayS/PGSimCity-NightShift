import test from 'node:test'
import assert from 'node:assert/strict'
import { Attempt, allowance, countdown, guide } from '../src/attempt'
import { difficultyFrom } from '../src/difficulty'
import { campaigns, saveKey, makeRun } from '../src/missions'
import { Pressure, swapTrace } from '../src/pressure'
import { studyView } from '../src/studyView'

test('default and old checkpoints stay on Medium, levels and campaigns never share saves', () => {
  const slots = new Set()
  for (const [key, group] of Object.entries(campaigns)) {
    assert.equal(saveKey(key, 'medium'), group.saved)
    for (const level of ['easy', 'medium', 'hard']) slots.add(saveKey(key, level))
  }
  assert.equal(slots.size, 12)
  for (const [query, want] of [
    ['', 'medium'],
    ['difficulty=toString', 'medium'],
    ['difficulty=easy', 'easy'],
    ['difficulty=hard', 'hard'],
  ])
    assert.equal(difficultyFrom(new URLSearchParams(query)), want)
})

test('unlimited Easy protects points and relay, Hard counts down across both consoles', () => {
  for (const [key, group] of Object.entries(campaigns))
    for (let i = 0; i < group.list.length; i++) {
      const run = makeRun(key, i)
      const easy = new Attempt(key, run, 'easy')
      assert.match(guide(easy, false), /Unlimited/)
      for (let k = 0; k < 12; k++) {
        const before = run.misses++
        assert.equal(easy.protect(before, true), false)
      }
      easy.tick(9999)
      assert.equal(easy.failed, false)
      assert.equal(run.misses, 0)
      const a = new Attempt(key, run, 'hard')
      assert.ok([1, 2].includes(a.limit))
      if (allowance(key, i)) assert.ok(a.limit < allowance(key, i))
      const total = a.remaining
      assert.equal(a.gate, undefined)
      a.tick(7)
      run.phase = 1
      assert.ok(a.gate)
      a.tick(total - 7.5)
      assert.equal(countdown(a.remaining), '0:01')
      a.tick(1)
      assert.ok(a.failed)
      assert.equal(a.remaining, 0)
      const retry = new Attempt(key, a.retry(), 'hard')
      assert.equal(retry.remaining, total)
      assert.equal(retry.run.phase, 0)
      assert.equal(retry.failed, false)
      assert.equal(retry.pressure.stage, 0)
    }
})

test('all 16 extra cases require evidence and only one safe choice at each stage', () => {
  for (const [key, group] of Object.entries(campaigns))
    for (let i = 0; i < group.list.length; i++) {
      for (const seed of [0, 1, 2, 65535]) {
        const p = new Pressure(key, i, seed)
        assert.equal(p.commit(), 'skip')
        while (!p.done) {
          const initial = p.stage
          assert.match(p.view(), /commitPlan/)
          assert.equal(p.options.filter((o) => !o[1]).length, 1)
          const answer = p.options.findIndex((o) => !o[1])
          for (let j = 0; j < p.options.length; j++) p.select(j)
          for (let j = 0; j < p.options.length; j++) {
            if (j === answer) continue
            p.select(j)
            assert.equal(p.commit(), 'fail')
            assert.ok(p.error.length > 24)
            assert.equal(p.stage, initial)
          }
          p.select(answer)
          assert.equal(p.commit(), 'ok')
          assert.equal(p.stage, initial + 1)
        }
        assert.ok(p.result.length > 30)
        assert.equal(p.commit(), 'skip')
      }
    }
})
test('one long reader wastes a short native attempt, queues the long one and allows extension retries', () => {
  assert.deepEqual(swapTrace(60000, 'short'), { attempts: 1, peak: 200, swapped: false, delayed: 9000 })
  assert.deepEqual(swapTrace(60000, 'long'), { attempts: 1, peak: 60090, swapped: true, delayed: 2704050 })
  assert.deepEqual(swapTrace(60000, 'retry'), { attempts: 65, peak: 1000, swapped: true, delayed: 45000 })
  assert.ok(swapTrace(30, 'short').swapped)
  assert.throws(() => swapTrace(Infinity, 'retry'))
  const p = new Pressure('pg19', 4, 0)
  p.select(2)
  assert.equal(p.commit(), 'skip')
  p.select(0)
  assert.equal(p.commit(), 'skip')
  p.select(1)
  assert.equal(p.commit(), 'fail')
  p.select(2)
  assert.equal(p.commit(), 'ok')
  assert.match(p.view(), /--no-kill-backend/)
})
test('the two NOT NULL transactions must commit separately before the clone plan comparison', () => {
  const p = new Pressure('pg19', 2, 0)
  p.select(2)
  assert.equal(p.commit(), 'fail')
  assert.match(p.error, /ACCESS EXCLUSIVE/)
  p.select(1)
  assert.equal(p.commit(), 'ok')
  assert.match(p.view(), /convalidated = false/)
  p.select(1)
  assert.equal(p.commit(), 'ok')
  assert.match(p.result, /SHARE UPDATE EXCLUSIVE/)
})
test('pg_createsubscriber is visible before any input, with a free plan before the real choice', () => {
  const r = makeRun('pg19', 0)
  const view = () => studyView(r.study, 0, 0)
  assert.match(view(), /pg_createsubscriber/)
  assert.equal(r.act('preflight'), false)
  r.act('select', r.study.targets.indexOf('18 · physical · 7D2'))
  r.act('toggle', 0)
  assert.equal(r.act('preflight'), true)
  assert.equal(r.study.step, 0)
  assert.match(view(), /Still a physical standby/)
  assert.equal(r.misses, 0)
  assert.equal(r.act('convert', 18), true)
  assert.match(view(), /No initial table copy/)
})
