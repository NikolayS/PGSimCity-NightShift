import test from 'node:test'
import assert from 'node:assert/strict'
import { footing, ShoeLibrary } from '../src/footing'
import library from '../src/footfalls.json'
import { sites, spawn } from '../src/shift'

test('the same footprint resolves to the correct material on stacked levels', () => {
  const floor = (x, z, floor, wet = false) => footing({ x, z, floor }, () => wet)
  assert.equal(floor(spawn.x, spawn.z, 0), 'tile')
  assert.equal(floor(8, -108, 0), 'asphalt')
  assert.equal(floor(8, -108, 0, true), 'puddle')
  assert.equal(floor(-7, -150, 0), 'pavers')
  assert.equal(floor(0, 40, 3, true), 'deck')
  assert.equal(floor(0, 40, -52, true), 'storage')
  assert.equal(floor(77, -92, -16, true), 'stairs')
  assert.equal(floor(77, -92, -42, true), 'lowerStairs')
  assert.equal(floor(88, -92, -15, true), 'deck')
  assert.equal(floor(89, -98, 0.02, true), 'deck')
  assert.equal(floor(0, -144, 8.48), 'ladder')
  assert.equal(floor(sites[1].x, sites[1].z, 0.72), 'grit')
  assert.equal(floor(sites[7].x, sites[7].z, -52), 'storage')
})

test('every take plays before refill and recent takes stay out of the draw', () => {
  let seed = 56
  const shoes = new ShoeLibrary(() => (seed = (seed * 16807) % 2147483647) / 2147483647)
  let start = 0
  for (const [bank, [first, n]] of Object.entries(library.banks)) {
    assert.equal(first, start)
    start += n
    const seen = []
    for (let pass = 0; pass < 12; pass++) {
      const unique = new Set()
      for (let i = 0; i < n; i++) {
        const hit = shoes.contact(bank, 'walk')
        const sample = Math.round(hit.offset / library.slot)
        assert.ok(sample >= first && sample < first + n)
        assert.ok(hit.offset + hit.duration < (sample + 1) * library.slot)
        assert.ok(!seen.slice(-Math.floor(n / 2)).includes(sample))
        unique.add(sample)
        seen.push(sample)
      }
      assert.equal(unique.size, n)
    }
  }
  assert.equal(start, 107)
})
test('walk, run and landing have distinct weight, with passing workers on their own takes', () => {
  const hit = (m) => new ShoeLibrary(() => 0.5).contact('tile', m)
  assert.ok(hit('run').rate > hit('walk').rate)
  assert.ok(hit('run').weight > hit('walk').weight)
  assert.ok(hit('land').rate < hit('walk').rate && hit('land').weight > hit('run').weight)
  const shoes = new ShoeLibrary(() => 0.5)
  const noCrew = new ShoeLibrary(() => 0.5)
  for (let i = 0; i < 90; i++) {
    shoes.contact('crew', 'pass')
    assert.deepEqual(shoes.contact('stairs', 'run'), noCrew.contact('stairs', 'run'))
  }
})
