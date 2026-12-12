import test from 'node:test'
import assert from 'node:assert/strict'
import { campaigns, initialCampaign, makeRun } from '../src/missions.ts'

test('PG19 is the default on the title and mission picker, existing routes still open', () => {
  for (const query of ['', '?missions', '?v=latest&missions', '?pg19&film'])
    assert.equal(initialCampaign(new URLSearchParams(query)), 'pg19')
  for (const key of Object.keys(campaigns))
    assert.equal(initialCampaign(new URLSearchParams('?' + key)), key)
  assert.equal(initialCampaign(new URLSearchParams('?film')), 'classic')
  assert.equal(new Set(Object.values(campaigns).map((c) => c.saved)).size, 4)
})

test('each mission starts at the right console with an independent score', () => {
  let count = 0
  for (const [key, group] of Object.entries(campaigns)) {
    const full = makeRun(key)
    assert.equal(full.single, false)
    assert.equal(full.current, group.list[0])
    assert.equal(group.topics.length, group.list.length)
    group.list.forEach((mission, index) => {
      const run = makeRun(key, index)
      assert.ok(group.topics[index].length)
      assert.equal(run.single, true)
      assert.equal(run.current, mission)
      assert.equal(run.targetId, mission.route?.[0] ?? index)
      assert.equal(run.score, 0)
      assert.equal(run.count, 0)
      assert.equal(run.phase, 0)
      assert.equal(run.recovered, false)
      count++
    })
    for (const invalid of [-1, 1.5, group.list.length])
      assert.throws(() => makeRun(key, invalid), RangeError)
  }
  assert.equal(count, 16)
})

test('a standalone fourth incident earns credit only for its own two actions', () => {
  const run = makeRun('classic', 3)
  for (const [answer, score] of [
    [1, 75],
    [2, 200],
  ]) {
    run.observe()
    assert.ok(run.respond(answer))
    assert.equal(run.score, score)
  }
  assert.equal(run.count, 1)
  assert.equal(run.restored[3], 'queue empty')
})
