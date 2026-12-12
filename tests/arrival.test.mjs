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
  // The reprise between REPACK and the titles is cut from the original take.
  const events = ['teo', 'alarm', 'radio', 'fence', 'storage', 'graveyard', 'out']
  let ms = 0
  for (const [i, chunk] of plan.chunks.entries()) {
    ms += chunk.duration_ms
    const insert = events[i] === 'out' ? cues.title - cues.graveyard : 0
    assert.equal((ms * 24) / 1000 + insert, cues[events[i]] - cues.island)
  }
})

test('the graveyard fits between the last incident and the final chord', () => {
  const beats = ['long', 'graveyard', 'contest', 'aisle', 'arch', 'marker', 'seal', 'title', 'out'].map(
    (k) => cues[k],
  )
  assert.ok(beats.every((f, i) => Number.isInteger(f) && (!i || f > beats[i - 1])))
  assert.equal(cues.aisle - cues.contest, 56) // stop in the pause before the next sentence
  assert.equal(cues.title - cues.graveyard, 6 * 24)
  assert.equal(cues.out - cues.island, 54 * 24)
})
