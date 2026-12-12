import test from 'node:test'
import assert from 'node:assert/strict'
import { firstLocation, requestText, deskTabs } from '../src/briefing'
import { Attempt, ticketHint } from '../src/attempt'
import { makeRun, campaigns } from '../src/missions'

test('every request starts the player at the right address with a distinct ticket and a clue', () => {
  const tickets = new Set()
  for (const [key, group] of Object.entries(campaigns)) {
    for (const [index] of group.list.entries()) {
      const run = makeRun(key, index)
      const brief = requestText(key, index)
      assert.equal(firstLocation(key, index), run.target.area)
      assert.ok(brief.length > 24)
      tickets.add(brief)
      assert.ok(ticketHint(new Attempt(key, run)).length > 14)
    }
  }
  assert.equal(tickets.size, 16)
  for (const where of ['street', 'ticket', 'welcome']) {
    for (const topic of ['request', 'navigate', 'hint'])
      assert.ok(deskTabs(where, 1).includes('id="' + where + '-' + topic + '"'))
  }
})

test('the PG19 help desk follows the decisions at the first console without grading a hint', () => {
  const run = makeRun('pg19', 0)
  const a = new Attempt('pg19', run)
  const score = run.score
  assert.match(ticketHint(a), /system ID/i)
  run.act(
    'select',
    run.study.targets.findIndex((x) => x.endsWith('7D2')),
  )
  assert.match(ticketHint(a), /schema changes/)
  run.act('toggle', 0)
  assert.match(ticketHint(a), /PG18/)
  assert.equal(run.score, score)
  run.act('preflight')
  run.act('convert', 18)
  assert.match(ticketHint(a), /extension binaries/)
  assert.equal(run.misses, 0)
})
