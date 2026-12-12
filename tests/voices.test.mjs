import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { cast, script, linesFor } from '../src/dialogue'

test('all crew and mission conversations resolve to published local clips', () => {
  const used = new Set(['relay'])
  for (const [route, count] of Object.entries({ pg19: 5, rush: 3, recovery: 3, classic: 5 })) {
    for (let mission = 0; mission < count; mission++)
      for (const phase of [0, 1])
        for (const known of [false, true])
          for (let id = 0; id < cast.length; id++) {
            const lines = linesFor(id, route, mission, phase, known)
            assert.equal(lines.length, 4)
            for (const key of lines) {
              assert.ok(script[key]?.text, key)
              assert.ok(cast[script[key].actor])
              used.add(key)
            }
            assert.equal(script[lines[0]].actor, id)
            assert.equal(script[lines[2]].actor, id)
            assert.equal(script[lines[3]].actor, 0)
          }
  }
  assert.deepEqual([...used].sort(), Object.keys(script).sort())
  const files = [...used].map((k) => k + '.mp3').sort()
  assert.deepEqual(
    readdirSync('public/voices')
      .filter((k) => k.endsWith('.mp3'))
      .sort(),
    files,
  )
  for (const file of files) {
    const blob = readFileSync('public/voices/' + file)
    assert.ok(blob.length > 9000, file)
    assert.equal(blob.subarray(0, 3).toString(), 'ID3')
  }
})
