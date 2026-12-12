import test from 'node:test'
import assert from 'node:assert/strict'
import { Register, gate, stops, withinYard, entries } from '../src/contest'
import { whispers } from '../src/whispers'

test('the six contest entries distinguish reversions, surviving fast path and shipped features', () => {
  assert.deepEqual(
    entries.map((e) => e.shape),
    ['split', 'lamp', 'stone', 'stone', 'stone', 'lamp'],
  )
  assert.deepEqual(
    entries.map((e) => e.win),
    [1, 2, 0, 2, 1, 0],
  )
  for (const entry of entries) {
    assert.equal(new Set(entry.answers).size, 3)
    assert.equal(entry.evidence.length, 2)
    for (const [name, href] of entry.evidence) {
      assert.ok(name)
      assert.match(href, /^https:\/\/(www\.postgresql\.org\/docs\/19\/|github\.com\/postgres\/postgres\/)/)
    }
  }
  assert.match(entries[0].story, /per row/)
  assert.match(entries[1].story, /ACCESS EXCLUSIVE/)
  assert.match(entries[2].story, /clean shutdown/)
  assert.match(entries[5].story, /falls back/)
})

test('the graveyard accepts the seven reading positions only on street level', () => {
  assert.equal(stops.length, entries.length + 1)
  for (const [i, p] of stops.entries()) {
    assert.equal(withinYard({ ...p, floor: 0 }), i)
    assert.equal(withinYard({ ...p, floor: -52 }), -1)
  }
  assert.equal(withinYard({ ...gate, floor: 0 }), 0)
  assert.equal(withinYard({ x: gate.x + 20, z: gate.z, floor: 0 }), -1)
})

test('visitors can explore out of order, reread markers and collect each story only once', () => {
  const book = new Register('broken data')
  assert.equal(book.total, 0)
  assert.equal(book.next(), 1)
  book.record(0)
  book.record(0)
  book.record(4)
  book.record(5)
  assert.equal(book.total, 3)
  assert.equal(book.next(4), 2)
  for (let i = 0; i < whispers.length; i++) {
    book.record(i, true)
    book.record(i, true)
  }
  assert.equal(book.total, 3)
  assert.equal(book.found, 4)
  const restored = new Register(book.marks + '.' + book.secrets)
  assert.equal(restored.found, 4)
  for (const id of [2, 3, 4]) {
    assert.equal(restored.next(), id)
    restored.record(id - 1)
  }
  assert.equal(restored.total, 6)
  assert.equal(restored.next(), 0)
  assert.equal(new Register().found, 0)
})
