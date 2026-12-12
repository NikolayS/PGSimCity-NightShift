import test from 'node:test'
import assert from 'node:assert/strict'
import { campaigns } from '../src/missions'
import { lessons, explainer, unlock, unlocked } from '../src/explainers'
import { reading } from '../src/reading'
import { conversation } from '../src/dialogue'

test('every case has optional reading and two different scene conversations', () => {
  const questions = new Set()
  const titles = new Set()
  for (const [route, { list }] of Object.entries(campaigns)) {
    assert.equal(list.length, lessons[route].length)
    assert.equal(list.length, reading[route].length)
    for (let i = 0; i < list.length; i++) {
      const html = explainer(route, i, true)
      const links = reading[route][i]
      assert.ok(html.startsWith('<details class="explainer">'))
      assert.equal(html.includes('PostgreSQL lab'), route === 'pg19')
      assert.ok(!titles.has(lessons[route][i][0]))
      titles.add(lessons[route][i][0])
      assert.ok(links.some(([kind]) => kind.startsWith('PG ')))
      for (const kind of ['Article', 'Source', 'PostgresFM']) assert.ok(links.some(([k]) => k === kind))
      for (const [, label, url] of links) {
        assert.equal(new URL(url).protocol, 'https:')
        assert.ok(html.includes(label))
        assert.ok(html.includes('href="' + url + '" target="_blank" rel="noopener noreferrer"'))
      }
      const heard = new Set()
      for (const phase of [0, 1]) {
        const chat = conversation(0, route, i, phase, false, heard)
        const choices = chat.choices(chat.hello.clip)
        const job = choices[0]
        const probe = chat.choices(job.clip)[0]
        for (const question of [job, probe, choices[2]]) {
          assert.ok(!questions.has(question.prompt), question.prompt)
          questions.add(question.prompt)
        }
        chat.choices(probe.clip)
        chat.choices(choices[2].clip)
      }
    }
  }
  assert.equal(titles.size, 16)
  assert.equal(questions.size, 96)
})

test('reading credit survives unavailable storage and separates both Crossing missions', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('blocked')
    },
  })
  try {
    assert.equal(unlocked('rush', 0), false)
    unlock('pg19', 0)
    assert.equal(unlocked('pg19', 0), true)
    assert.equal(unlocked('rush', 0), false)
    assert.equal(unlocked('pg19', 1), false)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})
