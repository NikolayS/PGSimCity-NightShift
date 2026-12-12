import assert from 'node:assert/strict'
import test from 'node:test'
import { playerRadius, separation, slidePast, shouldYield } from '../src/pedestrians'

const point = (x, z, y = 0) => ({ x, y, z })
const npc = point(0, 0)
test('walking, jumping and boosted steps stop at the crew, even when both endpoints are outside', () => {
  for (const height of [0, 0.9]) {
    for (const dz of [0.04, 0.126, 0.27, 0.46, 2.5]) {
      const from = point(0, -separation - 0.01, height)
      const to = point(0, from.z + dz, height)
      assert.ok(slidePast(from, to, npc))
      assert.ok(Math.abs(to.z + separation) < 1e-6)
    }
  }
  assert.ok(separation > playerRadius)
})
test('a glance slides past the shoulder and never locks the player in contact', () => {
  const start = point(0.45, -0.75)
  const to = point(0.45, -0.3)
  assert.ok(slidePast(start, to, npc))
  assert.ok(to.x > start.x && to.z > start.z)
  for (let j = 0; j <= 50; j++)
    assert.ok(
      Math.hypot(start.x + ((to.x - start.x) * j) / 50, start.z + ((to.z - start.z) * j) / 50) >=
        separation - 1e-6,
    )
  const contact = point(0, -separation)
  assert.equal(slidePast(contact, point(0, -1), npc), false)
  assert.equal(slidePast(contact, point(0.1, -separation), npc), false)
})
test('overpasses stay clear and old positions inside a character are recoverable', () => {
  assert.equal(slidePast(point(0, -1, 8), point(0, 0, 8), npc), false)
  assert.equal(slidePast(point(0, -1), point(0, 0), point(0, 0, 4)), false)
  for (const start of [point(0, 0), point(0, 0.58)]) {
    const to = { ...start }
    assert.ok(slidePast(start, to, npc))
    assert.ok(Math.hypot(to.x, to.z) >= separation)
  }
})
test('a patrol yields to a stationary player without getting trapped walking away', () => {
  const eye = point(0, 0, 1.7)
  assert.ok(shouldYield(eye, point(0, 1.09), 0, 1))
  assert.equal(shouldYield(eye, point(0, 1), 0, 1.02), false)
  assert.equal(shouldYield(eye, point(0, 1, 5), 0, 0.88), false)
})
