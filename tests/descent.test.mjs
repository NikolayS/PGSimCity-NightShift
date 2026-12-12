import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ServiceLift,
  bottom,
  dockAt,
  lowerDock,
  topDock,
  shaft,
  inStair,
  hallEnd,
  streetEnd,
  stairPath,
  storageReading,
} from '../src/descent'
import { initialCampaign, linkedMission, makeRun } from '../src/missions'
import { storageSite } from '../src/shift'
import { TABLES, tableX } from '../upstream/src/world/layout'

const feet = ({ x, z, y }) => ({ x, z, floor: y, height: 0, velocity: 0, yaw: 0, pitch: 0 })
test('mission links use board numbers, start separately and never replace the default', () => {
  for (const [query, campaign, mission] of [
    ['mission=5', 'pg19', 4],
    ['recovery&mission=3', 'recovery', 2],
  ]) {
    const params = new URLSearchParams(query)
    assert.equal(initialCampaign(params), campaign)
    assert.equal(linkedMission(params, campaign), mission)
    const run = makeRun(campaign, mission)
    assert.ok(run.single)
    assert.equal(run.targetId, storageSite)
    assert.equal(run.target.y, bottom)
    run.phase = 1
    assert.equal(run.targetId, 0)
  }
  for (const q of ['', '0', '3.5', '19', '-1', 'oops'])
    assert.equal(linkedMission(new URLSearchParams('mission=' + q), 'pg19'), undefined)
})

test('a turn on the stacked stairs stays on its own flight, in both directions', () => {
  const down = stairPath(feet(streetEnd), true, 500)
  assert.deepEqual(down.at(-1), hallEnd)
  assert.deepEqual(stairPath(feet(hallEnd), false, 500), [...down].reverse())
  assert.equal(down.filter((a) => a.x === 78).length, 7)
  for (let i = 1; i < down.length - 1; i++) {
    const p = feet(down[i])
    assert.ok(inStair(p))
    assert.deepEqual(stairPath(p, true, 2)[1], down[i + 1])
    assert.deepEqual(stairPath(p, false, 2)[1], down[i - 1])
  }
  assert.ok(inStair({ x: 70.1, z: -92, floor: -51.95 }))
  assert.ok(!inStair(feet(lowerDock)))
  assert.ok(!inStair(feet(topDock)))
})

test('board only at the correct height, ride with the cab and exit on solid ground', () => {
  const lift = new ServiceLift(),
    p = feet(topDock)
  assert.equal(dockAt({ ...p, floor: bottom }), undefined)
  assert.equal(lift.start({ ...p, height: 1 }), false)
  assert.equal(lift.start({ ...p, z: -99 }), false)
  for (const target of [lowerDock, topDock]) {
    assert.ok(lift.start(p))
    assert.equal(lift.start(p), false)
    let movingFrames = 0
    for (let i = 0; i < 480 && lift.moving; i++) {
      const y = p.floor
      lift.tick(p, 1 / 60)
      assert.ok(Math.abs(p.floor - y) < 0.4)
      if (lift.y < shaft.y - 0.01 && p.floor > bottom + 0.01) {
        assert.equal(p.floor, lift.y)
        assert.equal(p.x, shaft.x)
        assert.equal(p.z, shaft.z)
        movingFrames++
      }
    }
    assert.ok(movingFrames > 200)
    assert.equal(lift.moving, false)
    assert.equal(dockAt(p), target)
    assert.equal(p.floor, target.y)
  }
  lift.start(p)
  lift.tick(p, 4)
  lift.reset()
  assert.equal(lift.moving, false)
  assert.equal(lift.y, shaft.y)
})

test('the storage scanner uses the city catalog and distinguishes the layers', () => {
  for (const [i, t] of TABLES.entries())
    assert.equal(storageReading({ floor: bottom, x: tableX(i), z: -52 }), 'storage.table.' + t.id)
  assert.equal(storageReading({ floor: -23, x: 68, z: -90 }), 'os.cache')
  assert.equal(storageReading({ floor: -27, x: 68, z: -90 }), 'storage.durability')
  assert.equal(storageReading(feet(hallEnd)), 'disk.array')
  assert.equal(storageReading({ floor: bottom, x: 0, z: 0 }), 'storage.datadir')
})
