import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameMeter, Resolution, reflectionScale } from '../src/performance.ts'
test('FPS follows frame timestamps, including slow frames, and excludes pause time', () => {
  const m = new FrameMeter()
  m.sample(0)
  for (let i = 1; i < 45; i++) assert.equal(m.sample((i * 1000) / 60), undefined)
  assert.equal(m.sample(750), 60)
  assert.equal(m.sample(1750), 1)
  m.reset()
  assert.equal(m.sample(200000), undefined)
  assert.equal(m.sample(201000), 1)
})
test('Auto reduces pixels on sustained load and waits for headroom before increasing detail', () => {
  const r = new Resolution(),
    initial = r.budget()
  for (const f of [30, 25, 60, 25]) assert.equal(r.observe(f), false)
  assert.ok(r.observe(29))
  assert.ok(r.budget() < initial)
  for (let i = 0; i < 17; i++) assert.equal(r.observe(60), false)
  assert.ok(r.observe(60))
  assert.equal(r.budget(), initial)
  for (let i = 0; i < 100; i++) r.observe(25)
  assert.ok(r.budget() >= 760000)
})

test('Auto reduces the actual phone and small laptop buffers, even after a long fast run', () => {
  for (const screen of [
    [390, 844, 3],
    [844, 390, 2],
    [1280, 720, 1],
    [1600, 900, 0.8],
  ]) {
    const r = new Resolution()
    const start = r.scale(...screen)
    assert.equal(start, Math.min(1.25, Math.max(1, screen[2])))
    for (let i = 0; i < 40; i++) assert.equal(r.observe(60), false)
    const reduced = []
    for (let i = 0; i < 40; i++) if (r.observe(26)) reduced.push(r.scale(...screen))
    assert.equal(reduced.length, 2)
    assert.ok(start > reduced[0] && reduced[0] > reduced[1])
    assert.ok(reduced[1] >= 0.78 * start)
    for (let i = 0; i < 40; i++) if (r.observe(60)) r.scale(...screen)
    assert.equal(r.scale(...screen), start)
  }
})

test('a desktop-to-phone resize discards steps above the device ceiling', () => {
  const r = new Resolution()
  r.scale(1920, 1080, 2)
  for (let i = 0; i < 40; i++) r.observe(60)
  assert.equal(r.budget(), 2080000)
  const start = r.scale(390, 844, 3)
  assert.equal(r.observe(30), false)
  assert.equal(r.observe(30), true)
  assert.ok(r.scale(390, 844, 3) < start)
})

test('the asphalt mirror follows the drawing buffer and caps the total pixels', () => {
  assert.equal(reflectionScale(488, 1055), 0.5)
  assert.equal(reflectionScale(1055, 488), 0.5)
  assert.equal(reflectionScale(1920, 1080), 0.4)
})
