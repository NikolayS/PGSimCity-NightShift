import test from 'node:test'
import assert from 'node:assert/strict'
import { Shift, cases, walkable, route } from '../src/shift.ts'

test('every incident needs both a diagnosis and an intervention before recovery', () => {
  const s = new Shift()
  assert.equal(cases.length, 5)
  for (const c of cases) {
    assert.equal(s.current, c)
    assert.equal(s.respond(-1), false)
    for (const step of c.steps) {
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

test('the marked walking route clears the buildings at every turn', () => {
  let from = { x: 0, z: 38 }
  for (const target of cases) {
    const path = route(from, target)
    assert.ok(path.length)
    for (const p of path) {
      const n = Math.ceil(Math.hypot(p.x - from.x, p.z - from.z) * 10)
      for (let k = 0; k <= n; k++) {
        const t = n ? k / n : 0
        assert.ok(walkable(from.x + (p.x - from.x) * t, from.z + (p.z - from.z) * t))
      }
      from = p
    }
    assert.ok(Math.hypot(target.x - from.x, target.z - from.z) < 2.8)
  }
  assert.equal(walkable(24, 24), false)
  assert.equal(walkable(0, 65), false)
})

test('parked cars, rail columns and consoles are solid, including along the suggested route', () => {
  assert.equal(walkable(4.13, 31), false)
  assert.equal(walkable(-16, 0), false)
  for (const c of cases) assert.equal(walkable(c.x, c.z), false)
  for (const from of [
    { x: 2.6, z: 31.6 },
    { x: -8.6, z: -30 },
    { x: 40.2, z: 5 },
    { x: -38, z: 48 },
  ]) {
    if (!walkable(from.x, from.z)) continue
    for (const target of cases) {
      const path = route(from, target)
      assert.ok(path.length > 0)
      assert.ok(path.every((p) => walkable(p.x, p.z)))
    }
  }
})
