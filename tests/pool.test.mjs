import assert from 'node:assert/strict'
import test from 'node:test'
import { CITY, bufferPoolBottomY, bufferPoolSurfaceY } from '../upstream/src/world/layout'
import { Swim, DiveLog, inBasin, inPool, gates, poolReading, swimExit } from '../src/pool'
const sample = { usedCount: 80, sampleFrames: 256 }
const level = bufferPoolSurfaceY(sample)
const { halfSpan, baseY } = CITY.buf
const walker = (x = 0, z = 0, floor = baseY) => ({ x, z, floor, height: 0, velocity: 0 })
function advance(s, p, t, water = sample, dive = false, rise = false) {
  const splashes = []
  for (let i = 0; i < t * 50; i++) {
    s.step(p, p.x, p.z, 0.02, water, dive, rise, (...a) => splashes.push(a))
    assert.ok(p.floor >= bufferPoolBottomY(p.x, p.z))
  }
  return splashes
}

test('the four original ramps reach the water and return to the same deck', () => {
  assert.equal(gates.length, 4)
  for (const g of gates) {
    const swim = new Swim()
    const start = g.point(halfSpan)
    const p = walker(start.x, start.z, CITY.deck.top)
    const walk = (i) => {
      const q = g.point(halfSpan - i / 10)
      swim.step(p, q.x, q.z, 0.02, sample, false, false, () => {})
      assert.ok(p.floor >= bufferPoolBottomY(q.x, q.z))
    }
    for (let i = 0; i < 100; i++) walk(i)
    advance(swim, p, 1)
    assert.ok(swim.wet)
    assert.ok(Math.abs(p.floor + swim.eye - level - 0.22) < 1e-6)
    for (let i = 99; i >= 0; i--) walk(i)
    assert.equal(swim.wet, false)
    assert.ok(Math.abs(p.floor - CITY.deck.top) < 1e-6)
    assert.equal(swim.eye, 1.7)
  }
})
test('shallow and full pools allow diving, an idle float and an accelerated rise', () => {
  for (const water of [sample, { ...sample, usedCount: 256 }]) {
    const swim = new Swim(),
      p = walker(0, 0, bufferPoolSurfaceY(water))
    assert.equal(advance(swim, p, 2, water).length, 1)
    assert.equal(advance(swim, p, 1, water).length, 0)
    assert.equal(advance(swim, p, 2, water, true).length, 1)
    assert.equal(swim.submerged, true)
    assert.ok(p.floor + swim.eye < bufferPoolSurfaceY(water))
    advance(swim, p, 3, water)
    assert.equal(swim.submerged, false)
    advance(swim, p, 2, water, true)
    advance(swim, p, 1, water, false, true)
    assert.ok(p.floor + swim.eye > bufferPoolSurfaceY(water))
    assert.equal(swim.submerged, false)
    assert.equal(p.height, 0)
    assert.equal(p.velocity, 0)
  }
})
test('no water in the storage hall or when all sampled frames are free', () => {
  assert.equal(inBasin(walker(0, 0, CITY.storage.y)), false)
  assert.equal(inBasin(walker(0, 0)), true)
  const p = walker(),
    s = new Swim()
  assert.equal(advance(s, p, 1, { ...sample, usedCount: 0 }).length, 0)
  assert.equal(s.wet, false)
  assert.equal(p.floor, baseY)
})
test('release coasts briefly and reset removes all swimming input', () => {
  const p = walker(),
    s = new Swim()
  advance(s, p, 1)
  s.glide(p, 0.1, 0, 0.02, false)
  const coast = s.glide(p, 0, 0, 0.02, false)
  assert.ok(coast.x > 0 && coast.x < 0.1)
  s.reset()
  assert.deepEqual(s.glide(p, 0, 0, 0.02, false), { x: 0, z: 0 })
})
test('the route exits in a real opening, even from a corner or beside a ramp', () => {
  for (const x of [-44, -29, 0, 22, 44])
    for (const z of [-44, -19, 0, 31, 44]) {
      const p = walker(x, z)
      const { path, exit } = swimExit(p, 400)
      assert.deepEqual(swimExit(p, 6).path, path.slice(0, 6))
      assert.ok(!inPool(exit.x, exit.z))
      const last = path.findLast((q) => inPool(q.x, q.z))
      assert.ok(bufferPoolBottomY(last.x, last.z) > 1.9)
      assert.ok(path.every((q, i) => !i || Math.hypot(q.x - path[i - 1].x, q.z - path[i - 1].z) <= 1.00001))
    }
})
test('frame numbers, state and occupancy come from the live representative sample', () => {
  const b = { ...sample, valid: [1], dirty: [1], pinned: [1], usage: [3], rel: [0], blk: [9] }
  const sim = { buffers: b, tables: [{ def: { name: 'orders' } }] }
  const reading = () => poolReading(-halfSpan, -halfSpan, sim)
  assert.match(reading().title, /31% of sample/)
  assert.match(reading().detail, /Frame 0 · Dirty · Pinned · orders #9 · usage_count 3/)
  b.dirty[0] = b.pinned[0] = 0
  assert.match(reading().detail, /Clean · orders/)
  b.valid[0] = 0
  assert.equal(reading().detail, 'Frame 0 · Free')
  assert.match(poolReading(0, 0, sim).detail, /Outside sample/)
})

test('shallow water uses a lower diving posture and reports depth', () => {
  const s = new Swim(),
    p = walker()
  const water = { sampleFrames: 256, usedCount: 22 }
  advance(s, p, 2, water, true)
  assert.equal(s.submerged, true)
  assert.ok(s.depth > 0.1 && s.depth < 0.45)
  advance(s, p, 2, water, false, true)
  assert.equal(s.depth, 0)
  assert.equal(s.submerged, false)
})

test('the dive log uses live states, steers toward active rows and only logs on a dive', () => {
  const log = new DiveLog()
  const b = {
    ...sample,
    valid: new Uint8Array(256),
    dirty: new Uint8Array(256),
    pinned: new Uint8Array(256),
  }
  const z = -9.5 * CITY.buf.pitch,
    x = 0.5 * CITY.buf.pitch
  const id = 6 * 32 + 16
  assert.match(log.read(x, 0, 0, false, b, 0).detail, /↑/)
  assert.match(log.read(x, 0, Math.PI, false, b, 0).detail, /↓/)
  assert.equal(log.read(x, z, 0, false, b, 1).found, false)
  assert.equal(log.read(x, z, 0, true, b, 2).found, true)
  assert.equal(log.read(x, z, 0, true, b, 3).found, false)
  b.valid[id] = b.pinned[id] = 1
  assert.equal(log.read(x, z, 0, true, b, 4).found, true)
  assert.match(log.read(x, z, 0, true, b, 7).detail, /Pinned/)
  b.dirty[id] = 1
  assert.match(log.read(x, z, 0, true, b, 8).title, /complete/)
  assert.equal(log.seen, 7)
})
