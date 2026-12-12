import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, RepeatWrapping } from 'three'
import { Wake, waterBudget, waveField } from '../src/ripples'

test('surface wake follows travel, settles, and skips cuts and dives', () => {
  const wake = new Wake()
  const p = new Vector3(0, 0.22, 2)
  let t = 0
  const swim = (dx = 0, dz = 0, reduced = false) => {
    p.x += dx
    p.z += dz
    t += 1 / 60
    wake.sample(p, 0, t, reduced)
  }
  swim()
  for (let i = 0; i < 50; i++) swim(0.06, -0.04)
  assert.ok(wake.motion.x > 3.5 && wake.motion.y < -2.3)
  for (let i = 0; i < 70; i++) swim()
  assert.ok(wake.motion.length() < 0.01)
  swim(0.04)
  swim(20)
  assert.equal(wake.motion.length(), 0)
  swim(0.06)
  p.y = -0.84
  swim(0.04)
  assert.equal(wake.motion.length(), 0)
  p.y = 0.21
  swim(0.05)
  swim(0.05, 0, true)
  assert.equal(wake.motion.length(), 0)
})
test('wave texture tiles, filters at a distance, and does not bias the normal in one direction', () => {
  const f = waveField()
  assert.ok(f.generateMipmaps)
  assert.equal(f.wrapS, RepeatWrapping)
  assert.equal(f.wrapT, RepeatWrapping)
  const pixels = f.image.data
  for (const c of [0, 1]) {
    let mean = 0,
      energy = 0
    for (let i = c; i < pixels.length; i += 4) {
      mean += pixels[i] - 127.5
      energy += (pixels[i] - 127.5) ** 2
    }
    assert.ok(Math.abs((mean * 4) / pixels.length) < 1)
    assert.ok((energy * 4) / pixels.length > 400)
  }
  f.dispose()
})
test('the planar pass preserves aspect ratio and caps its pixel count', () => {
  for (const [w, h] of [
    [390, 844],
    [768, 1366],
    [1366, 768],
    [3024, 1800],
    [3840, 2160],
  ]) {
    for (const level of ['reduced', 'ultra']) {
      const [x, y] = waterBudget(w, h, level)
      assert.ok(Math.abs(x / y / (w / h) - 1) < 0.006)
      assert.ok(x * y <= (level === 'ultra' ? 832000 : 261000))
    }
  }
})
