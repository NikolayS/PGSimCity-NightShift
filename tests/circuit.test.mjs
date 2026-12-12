import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Group } from 'three'
import { Attempt } from '../src/attempt.ts'
import { campaigns, makeRun } from '../src/missions.ts'
import { circuit } from '../src/circuit.ts'
import { Recovery } from '../src/recovery.ts'
import { createTraffic } from '../src/traffic.ts'
import { firstNote, explainer } from '../src/explainers.ts'

test('each mission opens with a finite flight status specific to its incident', () => {
  let count = 0
  for (const [key, campaign] of Object.entries(campaigns))
    for (const i of campaign.list.keys()) {
      const r = makeRun(key, i),
        attempt = new Attempt(key, r)
      const view = circuit(attempt)
      assert.ok(view.value && view.source && view.destination && view.detail)
      assert.doesNotMatch(JSON.stringify(view), /NaN|Infinity|undefined/)
      count++
    }
  assert.equal(count, 16)
})
test('the flight display follows the actual subscriber, queue and sequence state', () => {
  const r = new Recovery(0, 42, false, true),
    a = new Attempt('pg19', r)
  const view = () => circuit(a)
  const act = (...args) => assert.ok(r.act(...args))
  assert.equal(view().state, 'flow')
  act('select', 0)
  act('toggle', 0)
  act('convert', 18)
  assert.equal(view().state, 'wait')
  act('toggle', 1)
  act('toggle', 2)
  act('upgrade')
  act('rate', 160)
  assert.match(view().detail, /20 MiB\/s building/)
  act('rate', 360)
  assert.match(view().detail, /180 MiB\/s draining/)
  act('apply')
  act('queue', 15000)
  act('fence')
  assert.equal(view().value, '8,775 queued')
  act('sync')
  assert.match(view().detail, /Sequence aligned/)
  act('route')
  assert.equal(view().state, 'ready')
})
test('native timeout, long wait and extension retries agree with the traffic display in every option order', () => {
  for (let seed = 0; seed < 3; seed++) {
    const r = new Recovery(4, seed, false, true)
    r.phase = 1
    const a = new Attempt('pg19', r, 'hard')
    for (const [name, state, count] of [
      ['200 ms', 'offline', '9,000'],
      ['90 s', 'wait', '2,704,050'],
      ['pg_repack', 'retry', '45,000'],
    ]) {
      a.gate.select(a.gate.options.findIndex(([text]) => text.includes(name)))
      const view = circuit(a)
      assert.equal(view.state, state)
      assert.equal(view.value, count + ' delayed')
    }
  }
  for (const body of [firstNote('pg19', 4), explainer('pg19', 4)]) {
    assert.match(body, /Álvaro and Antonín/)
    assert.match(body, /one shot/)
    assert.match(body, /postgresql\.org\/message-id\//)
  }
})
test('the six status drones never contribute fake backend IDs, flights or audio', () => {
  globalThis.matchMedia = () => ({ matches: false })
  try {
    const scene = new Scene(),
      pods = createTraffic(scene),
      target = new Group()
    const state = { backends: [], t: 0 }
    for (const flow of ['flow', 'ready', 'slow', 'wait', 'offline', 'retry']) {
      pods.mission(target, flow)
      pods.update(0.01, state)
      assert.equal(pods.count, 0)
      assert.equal(scene.children.filter((m) => m.count === 6).length, 3)
    }
    pods.mission()
    pods.update(0.01, state)
    assert.ok(scene.children.every((m) => !m.visible))
  } finally {
    delete globalThis.matchMedia
  }
})
