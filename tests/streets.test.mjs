import test from 'node:test'
import assert from 'node:assert/strict'
import { streetAt, streets, posts } from '../src/streets'
import { spawn, sites } from '../src/shift'

test('the opening approach changes name at the Backend Row junction', () => {
  assert.equal(streetAt(spawn.x, spawn.z), 'Arrivals Ave')
  for (const id of [0, 5]) assert.equal(streetAt(sites[id].x, sites[id].z), 'Backend Row')
  assert.equal(streetAt(sites[2].x, sites[2].z), 'Query Lane')
  assert.equal(streetAt(sites[1].x, sites[1].z), 'Maintenance Yard')
  assert.equal(streetAt(sites[4].x, sites[4].z), 'Standby B')
  assert.equal(streetAt(510, -510), '')
})
test('every street has signs facing across the correct road, close to its kerb', () => {
  const ids = new Set()
  for (const post of posts) {
    for (const [id, axis] of [
      [post.north, 'z'],
      [post.east, 'x'],
    ]) {
      if (id === undefined) continue
      ids.add(id)
      const road = streets[id]
      assert.equal(road.axis, axis)
      assert.ok(Math.abs(road.at - (axis === 'z' ? post.x : post.z)) <= 14)
    }
  }
  assert.equal(ids.size, streets.length)
})
test('the four existing trusses lead to shared memory', () => {
  for (const [x, z, name] of [
    [0, -75, 'North'],
    [4, 79, 'South'],
    [110, 26, 'East'],
    [-99, -11, 'West'],
  ])
    assert.equal(streetAt(x, z), name + ' Causeway')
  assert.equal(streetAt(5, -57), 'Shared Memory')
  assert.equal(streetAt(5, 0), 'Buffer Pool')
})
