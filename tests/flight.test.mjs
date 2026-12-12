import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Scene, Vector3 } from 'three'
import { createTraffic, routeFor } from '../src/traffic.ts'
import { createBus } from '../upstream/src/core/bus.ts'
import { createSim } from '../upstream/src/sim/model.ts'
import { backendPid, rid } from '../upstream/src/world/layout.ts'

test('only model traffic can create a query or result flight', () => {
  for (const [fn, label] of [
    [rid.query, 'SQL request'],
    [rid.result, 'Result'],
    [rid.bufReq, 'Buffer request'],
    [rid.bufRet, 'Buffer return'],
  ]) {
    const route = fn(2)
    assert.equal(routeFor({ route, source: 'model' }).label, label)
    assert.equal(routeFor({ route, source: 'model' }).slot, 2)
    assert.equal(routeFor({ route, source: 'ambient' }), undefined)
  }
  assert.equal(routeFor({ route: 'unrelated', source: 'model' }), undefined)
})

test('each hovering pod represents a blocked backend in the lock scenario', () => {
  globalThis.matchMedia = () => ({ matches: false })
  try {
    const pods = createTraffic(new Scene())
    const bus = createBus(),
      sim = createSim(bus)
    bus.on('flow', (q) => pods.receive(q))
    sim.runScenario('lock-pileup')
    let sawWait = false,
      sawSQL = false
    for (let i = 0; i < 220; i++) {
      sim.update(1 / 15)
      pods.update(1 / 15, sim.state)
      const active = pods.locations.slice(0, pods.count)
      const waiting = active.filter((q) => q.label === 'Lock wait').map((q) => q.pid)
      const expected = sim.state.backends
        .filter((b) => b.state === 'blocked')
        .map((b) => backendPid(b.slot))
      assert.deepEqual(waiting, expected)
      sawWait ||= waiting.length > 0
      sawSQL ||= active.some((p) => p.label === 'SQL request')
    }
    assert.ok(sawWait && sawSQL)
    pods.clear()
    assert.equal(pods.count, 0)
  } finally {
    delete globalThis.matchMedia
  }
})

test('distant and nearby pods carry the same request and PID', () => {
  globalThis.matchMedia = () => ({ matches: false })
  try {
    const scene = new Scene()
    const eye = scene.position.clone().set(650, 5, 650)
    const pods = createTraffic(scene, eye)
    const sim = createSim(createBus())
    assert.ok(pods.receive({ route: rid.query(2), source: 'model' }))
    pods.update(0.08, sim.state)
    assert.equal(pods.count, 1)
    const q = pods.locations[0]
    assert.equal(q.pid, backendPid(2))
    assert.equal(q.label, 'SQL request')
    const pose = q.pos.clone()
    const batchCount = () => scene.children.filter((m) => m.visible && m.count === 1).length
    assert.equal(batchCount(), 2)
    eye.copy(pose)
    pods.update(0, sim.state)
    assert.deepEqual(q.pos, pose)
    assert.equal(q.pid, backendPid(2))
    assert.equal(batchCount(), 3)
  } finally {
    delete globalThis.matchMedia
  }
})

test('the console fleet keeps all six beacons while switching to simpler geometry at distance', () => {
  globalThis.matchMedia = () => ({ matches: false })
  try {
    const scene = new Scene()
    const eye = new Vector3()
    const pods = createTraffic(scene, eye)
    pods.mission(new Group(), 'wait')
    function sample(z) {
      eye.z = z
      pods.update(0, { backends: [], t: 0 })
      assert.equal(pods.count, 0)
      const batches = scene.children.filter((m) => m.visible)
      const beacons = batches.find((m) => m.instanceColor)
      assert.equal(beacons.count, 6)
      const [red, green, blue] = beacons.instanceColor.array
      assert.ok(red > green && red > blue)
      return batches.reduce((n, m) => n + m.geometry.index.count * m.count, 0)
    }
    const close = sample(4)
    const far = sample(35)
    assert.ok(far < close / 10)
  } finally {
    delete globalThis.matchMedia
  }
})
