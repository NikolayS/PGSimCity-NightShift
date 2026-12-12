import test from 'node:test'
import assert from 'node:assert/strict'
import { campaigns } from '../src/missions'
import { notes } from '../src/fieldNotes'
import {
  lessons,
  explainer,
  unlock,
  unlocked,
  firstNote,
  streetNote,
  archived,
  missionNotes,
} from '../src/explainers'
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
      assert.match(html, /PostgreSQL lab · View results/)
      assert.match(html, /Disposable test clusters · PostgreSQL (17|18|19)/)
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

test('32 stops, including standalone first stops, retain reading and Hard rationale', () => {
  const headlines = new Set()
  for (const [route, { list }] of Object.entries(campaigns)) {
    assert.equal(notes[route].length, list.length)
    const complete = missionNotes(route)
    for (let i = 0; i < list.length; i++) {
      const [headline, question, why, check, hard] = notes[route][i]
      const first = firstNote(route, i)
      const full = explainer(route, i, false, true)
      assert.ok(!headlines.has(headline))
      headlines.add(headline)
      for (const text of [question, why, check]) {
        assert.ok(first.includes(text) && full.includes(text) && complete.includes(text))
      }
      assert.ok(!first.includes(hard) && !first.includes(lessons[route][i][4]))
      assert.ok(full.includes(hard) && complete.includes(hard))
      for (const html of [first, full, complete]) {
        for (const [, , url] of reading[route][i]) assert.ok(html.includes('href="' + url + '"'))
      }
      assert.equal(first.includes('<details open'), false)
      unlock(route, i, true)
      if (!unlocked(route, i)) assert.equal(archived(route, i), first)
      unlock(route, i)
      assert.equal(archived(route, i), explainer(route, i, true))
    }
  }
  assert.equal(headlines.size, 16)
})

test('both optional street explanations have sources and survive in the incident notes', () => {
  for (const index of [0, 1]) {
    const immediate = streetNote(index)
    const report = explainer('pg19', index, true)
    assert.ok(report.includes('Street challenge'))
    assert.match(immediate, /How to verify/)
    for (const [, , url] of reading.pg19[index]) {
      assert.ok(immediate.includes(url) && report.includes(url))
    }
  }
})
