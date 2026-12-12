import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { approachPath } from '../src/arrival.ts'
const arrival = approachPath([Math.sin(0.4), Math.cos(0.4)])
const cues = JSON.parse(readFileSync('tools/cues.json', 'utf8'))

test('the camera descends continuously via the original Home eye and clears the rail deck', () => {
  assert.deepEqual(arrival(cues.home).slice(0, 3), [-250, 285, -365])
  const last = arrival(cues.teo)
  assert.deepEqual(last.slice(0, 3), [1.88, 1.4, -151.58])
  let prev = arrival(cues.island)
  for (let f = cues.island + 1 / 16; f <= cues.teo; f += 1 / 16) {
    const pose = arrival(f),
      [x, y, z] = pose
    assert.ok(pose.every(Number.isFinite))
    assert.ok(y <= prev[1] && y >= 1.4)
    assert.ok(Math.abs(pose[3] - prev[3]) < 0.004 && Math.abs(pose[4] - prev[4]) < 0.006)
    if (y < 68 && z >= -192 && z <= -162) assert.ok(Math.abs(x) < 8)
    if (Math.abs(z + 159) < 3) assert.ok(y < 7)
    prev = pose
  }
})
test('orchestral plan, frame clock and street landing agree', () => {
  const plan = JSON.parse(readFileSync('tools/orchestra.json', 'utf8')).composition_plan
  const events = ['teo', 'alarm', 'radio', 'fence', 'storage', 'title', 'out']
  let ms = 0
  for (const [i, chunk] of plan.chunks.entries()) {
    ms += chunk.duration_ms
    assert.equal((ms * 24) / 1000, cues[events[i]] - cues.island)
  }
})
