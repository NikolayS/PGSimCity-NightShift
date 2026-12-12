import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { caseKey, reactions, Programme, serials, guests, returnCount } from '../src/radio/index'
import { whispers, whisperTurn } from '../src/whispers'
import { cast, script, linesFor, conversation } from '../src/dialogue'

test('all crew and mission conversations resolve to published local clips', () => {
  const prompts = new Set()
  const used = new Set(['relay'])
  for (const [route, count] of Object.entries({ pg19: 5, rush: 3, recovery: 3, classic: 5 })) {
    for (let i = 0; i < count; i++)
      for (const event of reactions) {
        const key = caseKey(route, i, event)
        assert.ok(cast[script[key].actor] && script[key].text, key)
        used.add(key)
      }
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
            const report = chat.report
            assert.ok(report.prompt)
            prompts.add(report.prompt)
            assert.equal(script[report.clip].actor, id)
            used.add(report.clip)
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
                known ? 'back-' + id + '-0' : 'crew-' + id + '-2',
              )
            }
            assert.equal(script[lines[0]].actor, id)
            assert.equal(script[lines[2]].actor, id)
            assert.equal(script[lines[3]].actor, 0)
          }
  }
  for (let id = 0; id < cast.length; id++) {
    const heard = new Set(['crew-' + id + '-2'])
    for (let i = 0; i <= returnCount; i++) {
      const chat = conversation(id, 'pg19', 0, 0, true, heard)
      const key = chat.hello.clip
      assert.equal(key, 'back-' + id + '-' + (i % returnCount))
      assert.equal(script[key].actor, id)
      chat.choices(key)
      used.add(key)
    }
  }
  assert.equal(prompts.size, 32)
  const people = [...cast, ...guests]
  let station = new Programme()
  const shows = new Set()
  for (let i = 0; i < 80; i++) {
    const before = station.peek()
    station = new Programme(station.save())
    const show = station.tune()
    assert.equal(show.title, before.title)
    assert.ok(!shows.has(show.title))
    shows.add(show.title)
    assert.equal(show.clips.length, 4)
    const speakers = show.clips.map((key) => script[key].actor)
    assert.equal(speakers[0], i % 8)
    assert.notEqual(speakers[0], speakers[1])
    assert.deepEqual(speakers.slice(0, 2), speakers.slice(2))
    for (const key of show.clips) {
      assert.ok(people[script[key].actor] && script[key].text)
      used.add(key)
    }
  }
  assert.equal(shows.size, serials.flat().length)
  assert.equal(new Programme('bad data').peek().title, station.peek().title)
  for (const { actor } of whispers) {
    const chat = conversation(actor, 'pg19', 0, 0, false, new Set())
    const [_, story] = chat.choices(chat.hello.clip)
    assert.equal(whisperTurn(actor, chat.hello.clip, chat.hello.clip, false), undefined)
    const cue = whisperTurn(actor, story.clip, chat.hello.clip, false)
    assert.deepEqual(whisperTurn(actor, chat.hello.clip, chat.hello.clip, true), cue)
    const key = cue.choices[0].clip
    assert.equal(script[key].actor, actor)
    used.add(key)
    const branches = whisperTurn(actor, key, chat.hello.clip, false)
    assert.equal(branches.choices.length, 2)
    for (const { clip, prompt } of branches.choices) {
      assert.ok(prompt)
      assert.equal(script[clip].actor, actor)
      const reward = whisperTurn(actor, clip, chat.hello.clip, false)
      assert.equal(reward.kind, 'reward')
      assert.equal(reward.story.actor, actor)
      used.add(clip)
    }
  }
  assert.equal(new Set(Object.values(script).map((l) => l.text)).size, 970)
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
