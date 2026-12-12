import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameMeter, Resolution } from '../src/performance.ts'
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
