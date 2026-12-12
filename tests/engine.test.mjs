import test from 'node:test'
import assert from 'node:assert/strict'
import { Shift, cases } from '../src/shift.ts'
import { ANCHOR, CITY } from '../upstream/src/world/layout.ts'

test('consoles stay close to their upstream owners, including the Query Lab ground link', () => {
  const anchors = [
    [0, 0, CITY.backend.z],
    ANCHOR.autovacLauncher,
    ANCHOR.planner,
    ANCHOR.archiver,
    ANCHOR.standbyBRecv,
  ]
  cases.forEach((c, i) => assert.ok(Math.hypot(c.x - anchors[i][0], c.z - anchors[i][2]) < 31, c.area))
})
test('recoveries require the PGSimCity engine to observe the expected result', () => {
  const shift = new Shift()
  for (let i = 0; i < 5; i++) {
    const state = shift.sim.state
    const before = [
      state.locks.length,
      state.xminHorizon,
      state.workMem.tempFiles,
      state.wal.archived,
      state.replication.standbys[1].appliedLsn,
    ]
    for (const a of [
      [1, 2],
      [0, 1],
      [2, 0],
      [1, 2],
      [0, 1],
    ][i]) {
      shift.observe()
      if (shift.inLab) shift.benchmark(4)
      assert.ok(shift.respond(a))
    }
    if (i === 0) assert.ok(before[0] > 0 && state.locks.length === 0)
    if (i === 1) assert.ok(state.xminHorizon > before[1] && !state.knobs.longRunningXact)
    if (i === 2) assert.ok(before[2] > 0 && state.workMem.spillingNodes === 0 && state.knobs.workMem === 4)
    if (i === 3)
      assert.ok(state.wal.archived > before[3] && state.disasterRecovery.archive.queueSegments === 0)
    if (i === 4)
      assert.ok(state.replication.standbys[1].appliedLsn > before[4] && !state.knobs.standbyBSlowApply)
    shift.advance()
  }
})

test('each checkpoint can start its own reproducible recovery', () => {
  for (const [index, answers] of [
    [1, 2],
    [0, 1],
    [2, 0],
    [1, 2],
    [0, 1],
  ].entries()) {
    const shift = new Shift(index)
    for (const a of answers) {
      shift.observe()
      if (shift.inLab) shift.benchmark(4)
      assert.ok(shift.respond(a), shift.current.area)
    }
    assert.ok(shift.restored[index])
  }
})

test('samples and a measured trial are required, including the budget constraint', () => {
  const horizon = new Shift(1)
  assert.equal(horizon.respond(0), false)
  horizon.observe()
  assert.match(horizon.sample, /\+5 s/)
  const lab = new Shift(2)
  lab.respond(2)
  assert.equal(lab.respond(0), false)
  assert.ok(lab.benchmark(2).files > 0)
  assert.equal(lab.benchmark(8).files, 0)
  assert.equal(lab.respond(0), false)
  assert.equal(lab.benchmark(4).files, 0)
  assert.ok(lab.respond(0))
})
