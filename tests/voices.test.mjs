import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { cast, script, linesFor, conversation } from '../src/dialogue'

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
            const heard = new Set()
            const chat = conversation(id, route, mission, phase, known, heard)
            assert.equal(chat.hello.clip, lines[0])
            assert.equal(chat.dispatch.clip, lines[3])
            const initial = chat.choices(chat.hello.clip)
            assert.equal(initial.length, 3)
            const [job, story, witness] = initial
            assert.equal(job.clip, lines[1])
            assert.equal(story.clip, lines[2])
            assert.notEqual(script[job.clip].actor, script[witness.clip].actor)
            const probe = chat.choices(job.clip)[0]
            const tip = chat.choices(witness.clip).find((t) => t.clip.endsWith('-tip'))
            assert.equal(script[tip.clip].actor, id)
            assert.notEqual(probe.prompt, job.prompt)
            assert.equal(script[probe.clip].actor, script[job.clip].actor)
            const [a, b] = chat.choices(story.clip)
            assert.notEqual(a.clip, b.clip)
            assert.equal(script[a.clip].actor, id)
            assert.equal(script[b.clip].actor, id)
            for (const t of [...initial, probe, tip, a, b]) {
              assert.ok(t.prompt && script[t.clip]?.text, t.clip)
              used.add(t.clip)
            }
            for (const reply of [a, b]) {
              const memory = new Set(heard)
              conversation(id, route, mission, phase, known, memory).choices(reply.clip)
              const revisit = conversation(id, route, mission, phase, true, memory)
              const key = revisit.hello.clip
              assert.ok(key.endsWith('-after-' + reply.clip.split('-').at(-1)))
              assert.equal(script[key].actor, id)
              used.add(key)
              const next = revisit.choices(key)
              assert.equal(next[0].clip, probe.clip)
              assert.ok(!next.some((t) => t.clip === story.clip))
              assert.equal(
                conversation(id, route, mission, phase, true, memory).hello.clip,
                'crew-' + id + '-2',
              )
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
