import test from 'node:test'
import assert from 'node:assert/strict'
import { Shift, cases } from '../src/shift.ts'

test('every incident needs both a diagnosis and an intervention before recovery', () => {
  const s = new Shift()
  assert.equal(cases.length, 5)
  for (const c of cases) {
    assert.equal(s.current, c)
    assert.equal(s.respond(-1), false)
    for (const step of s.steps) {
      if (s.needSample) s.observe()
      if (s.inLab) s.benchmark(4)
      assert.equal(s.step, step)
      assert.equal(step.options.filter((o) => o.length === 1).length, 1)
      assert.equal(s.respond(step.options.findIndex((o) => o.length > 1)), false)
      assert.equal(s.step, step)
      assert.equal(s.respond(step.options.findIndex((o) => o.length === 1)), true)
    }
    assert.equal(s.recovered, true)
    assert.equal(s.respond(0), false)
    s.advance()
  }
  assert.equal(s.done, true)
  assert.equal(s.misses, 10)
  assert.equal(s.score, 750)
})
