import test from 'node:test'
import assert from 'node:assert/strict'
import { campaigns, makeRun } from '../src/missions'
import { Attempt } from '../src/attempt'
import { cast } from '../src/dialogue'
import { brief, buildPrompt, providers, crew } from '../src/consult'
import { recorded } from '../src/recorded'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import { crewEndpoint, invocation, origin } from '../tools/agents.mjs'

test('Every incident has a reviewed call and both stops have independent drafts and questions', () => {
  const calls = new Set(),
    drafts = new Set(),
    questions = new Set(),
    people = new Set(),
    agents = new Set()
  for (const [key, mission] of Object.entries(campaigns)) {
    for (let index = 0; index < mission.list.length; index++) {
      const run = makeRun(key, index)
      const a = new Attempt(key, run)
      for (let phase = 0; phase < 2; phase++) {
        run.phase = phase
        const b = brief(a, 'Two samples read 40 and 51')
        const task = buildPrompt(b, b.question, true)
        assert.equal(b.id, [key, index, phase].join('-'))
        assert.equal(b.stop, phase + 1)
        assert.ok(task.includes(b.name + ' (' + b.role + ')'))
        assert.ok(task.includes('Two samples read 40 and 51'))
        assert.ok(task.includes(b.question))
        assert.equal(typeof b.drill.supported, 'boolean')
        assert.ok(b.sources.length > 0 && b.hint && b.drill.check && b.drill.claim)
        for (const hidden of [b.hint, b.drill.claim, b.call.answer]) assert.ok(!task.includes(hidden))
        assert.equal(b.call.question, recorded[key + '-' + index].question)
        assert.ok(b.call.answer.length > 50 && b.call.question.endsWith('?'))
        assert.ok(providers.includes(b.call.provider))
        agents.add(b.call.provider)
        people.add(b.call.caller)
        calls.add(b.call.question)
        drafts.add(b.drill.claim)
        questions.add(b.question)
        assert.equal(run.misses, 0)
      }
    }
  }
  assert.equal(calls.size, Object.keys(recorded).length)
  assert.equal(calls.size, 16)
  assert.equal(drafts.size, 32)
  assert.equal(questions.size, 32)
  assert.deepEqual(people, new Set(cast.map(([name]) => name)))
  assert.deepEqual(agents, new Set(providers))
})

test('All eight speakers request distinct evidence and a player can send a separate question', () => {
  const a = new Attempt('pg19', makeRun('pg19'))
  const qs = cast.map(([name, role], i) => {
    const b = brief(a, '', i)
    assert.equal(b.name, name)
    assert.equal(b.role, role)
    assert.equal(b.provider, crew[i][0])
    assert.match(buildPrompt(b, 'Where is Green?', false), /On-call player asks\nWhere is Green\?$/)
    assert.match(buildPrompt(b, b.question, true), /away from the terminal/)
    return b.question
  })
  assert.equal(new Set(qs).size, 8)
})
test('Hard escalations expose the current visible test without supplying future decisions or consuming time', () => {
  const a = new Attempt('pg19', makeRun('pg19', 4), 'hard')
  const before = a.remaining
  a.run.phase = 1
  const outdoor = brief(a, '')
  assert.equal(outdoor.escalation, false)
  assert.ok(!buildPrompt(outdoor, 'Help?', false).includes(a.gate.current.trace))
  const b = brief(a, 'preview 200 ms')
  assert.ok(b.escalation && b.hard)
  const prompt = buildPrompt(b, b.question, true)
  assert.ok(prompt.includes(a.gate.current.trace))
  assert.ok(prompt.includes('preview 200 ms'))
  assert.ok(!prompt.includes(a.gate.current.hint))
  assert.ok(!prompt.includes(a.gate.steps[1].trace))
  assert.equal(before, a.remaining)
  assert.equal(a.run.misses, 0)
  assert.ok(buildPrompt(brief(a, 'x'.repeat(10000)), 'q'.repeat(1200), false).length < 7200)
})

function request(handle, data, headers = {}, method = 'POST') {
  const req = Readable.from([JSON.stringify(data)])
  req.method = method
  req.url = '/_crew'
  req.headers = { origin, host: new URL(origin).host, 'content-type': 'application/json', ...headers }
  const res = new EventEmitter()
  res.writeHead = (status) => {
    res.status = status
  }
  res.end = (body) => {
    res.body = JSON.parse(body)
  }
  return handle(req, res, () => assert.fail('Unexpected fallthrough')).then(() => res)
}

test('Local desk requires a same-origin game brief, accepts only the three agent choices and serializes requests', async () => {
  const b = brief(new Attempt('pg19', makeRun('pg19')), 'A reading')
  const prompt = buildPrompt(b, 'What should I test?', false)
  const data = { provider: 'Codex', prompt }
  let uses = 0
  let release, ready
  const started = new Promise((r) => {
    ready = r
  })
  const handle = crewEndpoint(async (name, text) => {
    uses++
    assert.equal(name, 'Codex')
    assert.equal(text, prompt)
    ready()
    return new Promise((r) => {
      release = r
    })
  })
  assert.equal((await request(handle, data, { origin: 'https://example.org' })).status, 403)
  assert.equal((await request(handle, data, { host: 'example.org' })).status, 403)
  assert.equal((await request(handle, data, {}, 'GET')).status, 403)
  assert.equal((await request(handle, data, { 'content-type': 'text/plain' })).status, 403)
  assert.equal((await request(handle, { ...data, provider: 'other' })).status, 400)
  assert.equal((await request(handle, { ...data, prompt: 'unrelated task' })).status, 400)
  assert.equal((await request(handle, { ...data, prompt: prompt.repeat(100) })).status, 413)
  assert.equal(uses, 0)
  const first = request(handle, data)
  await started
  assert.equal((await request(handle, data)).status, 409)
  release('second opinion')
  const response = await first
  assert.equal(response.status, 200)
  assert.equal(response.body.reply, 'second opinion')
  assert.equal(uses, 1)
  for (const name of providers) {
    const [command, args, input] = invocation(name, prompt)
    assert.equal(command, { 'Claude Code': 'claude', Codex: 'codex', agy: 'agy' }[name])
    assert.equal(input || args.at(-1), prompt)
  }
})
test('CLI failures explain the next step without returning process diagnostics', async () => {
  const b = brief(new Attempt('classic', makeRun('classic')), '')
  const handle = crewEndpoint(async () => {
    throw Error('internal diagnostic')
  })
  const res = await request(handle, { provider: 'agy', prompt: buildPrompt(b, b.question, true) })
  assert.equal(res.status, 503)
  assert.doesNotMatch(res.body.error, /internal diagnostic/)
})
