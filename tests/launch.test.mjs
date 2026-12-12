import test from 'node:test'
import assert from 'node:assert/strict'
import { stationLayout, stationLens } from '../src/stationView'
import { campaigns, makeRun } from '../src/missions'
import { labResult, labScript } from '../src/labResults'
import { Attempt } from '../src/attempt'
import { circuit } from '../src/circuit'
import { existsSync } from 'node:fs'

test('inspection keeps the kiosk in the visible street on both layouts', () => {
  for (const [w, h, mode] of [
    [1440, 900, 'side'],
    [1000, 600, 'side'],
    [390, 844, 'strip'],
    [844, 390, 'compact'],
    [800, 700, 'compact'],
  ]) {
    assert.equal(stationLayout(w, h), mode)
    if (mode === 'compact') continue
    for (const d of [0.4, 1.5, 3]) {
      const lens = stationLens(w, h, d, h - 178)
      assert.ok(lens.fov > 0 && lens.fov <= 128)
      if (mode === 'side') assert.ok(w / 2 - lens.offsetX > w * 0.6)
      else assert.ok(Math.abs(h / 2 - lens.offsetY - 89) < 1)
    }
  }
})
test('each lab record links to the relevant reproducible test', () => {
  let count = 0
  for (const [key, campaign] of Object.entries(campaigns)) {
    for (const [i, incident] of campaign.list.entries()) {
      const script = labScript(key, i)
      const html = labResult(key, i, incident.name)
      assert.ok(html.includes(incident.name) && html.includes('tools/' + script))
      assert.ok(existsSync('tools/' + script))
      assert.match(html, /POSTGRES-REVIEW.md#evidence-by-incident/)
      assert.ok(!html.includes('undefined'))
      count++
    }
  }
  assert.equal(count, 16)
  assert.equal(labScript('rush', 2), 'verify-rush.sh')
  assert.equal(labScript('classic', 3), 'verify-slots.sh')
})
test('inspecting a spare cannot stop orders and a dry run cannot start conversion', () => {
  const shift = makeRun('pg19', 0)
  const a = new Attempt('pg19', shift)
  for (const [i, node] of shift.study.targets.entries()) {
    assert.ok(shift.act('select', i))
    const expected = node.endsWith('7D2')
    assert.equal(circuit(a).state, expected ? 'ready' : 'flow')
    assert.equal(shift.misses, 0)
  }
  shift.act(
    'select',
    shift.study.targets.findIndex((x) => x.endsWith('7D2')),
  )
  shift.act('toggle', 0)
  shift.act('preflight')
  assert.equal(circuit(a).state, 'flow')
  assert.match(circuit(a).detail, /still physical/)
  shift.act('convert', 18)
  assert.equal(circuit(a).state, 'wait')
})

import { PerspectiveCamera } from 'three'
import { streetAim, Trip } from '../src/streetInput'

test('street clicks prefer the visible crew or kiosk, then walk or look', () => {
  const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 200)
  camera.position.set(0, 1.65, 0)
  camera.updateMatrixWorld()
  const eye = { x: 0, z: 0, yaw: 0, pitch: 0, floor: 0 }
  const aim = (v, crew, station) => streetAim(camera, 0, v, eye, crew, station, false)
  const a = { x: 0, z: -2 },
    b = { x: 0, z: -15 }
  assert.equal(aim(0, a, b).kind, 'talk')
  assert.equal(aim(0, b, a).kind, 'station')
  assert.equal(aim(0.3, undefined, b).kind, 'look')
  const s = aim(-0.04)
  assert.equal(s.kind, 'walk')
  assert.ok(s.z >= -24 && s.z < 0)
  const walk = aim(-0.5)
  assert.ok(walk.z > -5 && walk.z < -4)
})

test('short walks stop at the click or when an obstacle prevents progress', () => {
  const trip = new Trip()
  const p = { x: 0, z: 0, yaw: 0, pitch: 0, floor: 0 }
  trip.goal = { kind: 'walk', x: 2, z: 0 }
  for (let i = 0; i < 55; i++) {
    const spot = trip.step(p, 1 / 60, 6.3)
    if (!spot) break
    const prev = p.x
    p.x = spot.x
    trip.moved(prev, 0, p, 1 / 60)
  }
  assert.ok(p.x > 1.91 && p.x <= 2)
  assert.equal(trip.walking, false)
  trip.goal = { kind: 'walk', x: 15, z: 0 }
  for (let i = 0; i < 12; i++) trip.moved(p.x, 0, p, 1 / 60)
  assert.equal(trip.walking, false)
  trip.toggle()
  assert.equal(trip.route, true)
  trip.stop()
  assert.equal(trip.walking, false)
})

test('express gates open before the train moves and the five cars stay on the viaduct', async () => {
  const { departure } = await import('../src/rail')
  const atStart = departure(0)
  assert.equal(atStart.open, 0)
  assert.equal(departure(1).open, 1)
  assert.equal(departure(1.5).x, atStart.x)
  assert.ok(departure(4).x < atStart.x)
  assert.ok(departure(15).x + 31 < -15)
  assert.ok(departure(600).x - 31 > -122)
})
test('selecting alternatives updates the station but never opens the gate in preview', () => {
  const r = makeRun('pg19', 2),
    a = new Attempt('pg19', r)
  for (const i of [0, 2, 1]) {
    r.act('query', i)
    assert.equal(circuit(a).state, i === 2 ? 'ready' : 'wait')
    assert.equal(r.phase, 0)
    assert.equal(r.score, 0)
  }
})
