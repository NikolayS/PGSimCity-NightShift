import test from 'node:test'
import assert from 'node:assert/strict'
import { CityCues, proximity, sources } from '../src/acoustics.ts'
import { renderPass, sampleRate, passingFlight, engines } from '../src/flyby'
import cues from '../src/cues.json'
import { ANCHOR } from '../upstream/src/world/layout.ts'
import { sites, spawn } from '../src/shift.ts'

const model = (commits = 0, archived = 0, active = false) => ({
  stats: { commits },
  wal: { archived },
  autovac: { workers: [{ active }] },
})
const ear = ([x, y, z]) => ({ x, y: y + 1.7, z })
const consoleAt = (index) => ({ ...sites[index], y: (sites[index].y ?? 0) + 1.7 })
const track = () => new CityCues(() => 0.25)

test('recordings are used, separated inside their audio file and bounded in time', () => {
  const used = new Set(Object.values(sources).flatMap((s) => s.clips))
  assert.deepEqual(used, new Set(Object.keys(cues)))
  let end = 0
  for (const [offset, duration] of Object.values(cues)) {
    assert.ok(offset - end > 0.05 && duration > 0 && duration < 7)
    end = offset + duration
  }
})

test('different sounds at the eight consoles, the pool, the shops and underground', () => {
  const location = (eye) => track().update(8, eye, model(12, 1))?.place
  assert.deepEqual(
    sites.map((_, i) => location(consoleAt(i))),
    ['tickets', 'yard', 'office', 'archive', 'shore', 'tickets', 'archive', 'vault'],
  )
  assert.equal(location(ear(ANCHOR.plaza)), 'pool')
  assert.equal(location(ear(ANCHOR.osCache)), 'drains')
  assert.equal(location({ ...spawn, y: 1.7 }), 'platform')
  assert.equal(proximity('pool', ear(ANCHOR.osCache), 0), 0)
  assert.equal(proximity('drains', ear(ANCHOR.plaza), 0), 0)
  assert.equal(location({ x: 0, y: 1.7, z: 122 }), undefined)
})

test('transaction, archive and vacuum sounds follow observed model activity', () => {
  for (const [idx, site, signal] of [
    [0, 'tickets', model(1)],
    [3, 'archive', model(0, 1)],
    [1, 'vacuum', model(0, 0, true)],
  ]) {
    const mixer = track()
    const eye = consoleAt(idx)
    assert.notEqual(mixer.update(7, eye, model())?.place, site)
    assert.equal(mixer.update(40, eye, signal)?.place, site)
    assert.notEqual(mixer.update(40.3, eye, signal)?.place, site)
    assert.notEqual(mixer.update(80, eye, model())?.place, site)
  }
  const mixer = track()
  mixer.update(1, ear(ANCHOR.plaza), model(1, 1))
  mixer.update(8, consoleAt(3), model(1, 1))
  assert.notEqual(mixer.update(9, consoleAt(3), model(1, 1))?.place, 'archive')
})

test('train cues follow the visible train and play once per crossing', () => {
  const eye = { x: 0, y: 1.7, z: -159 }
  const mixer = track(),
    trains = []
  for (let frame = 0; frame < 390; frame++) {
    const sound = mixer.update(frame / 10, eye, model())
    if (sound?.place === 'rail') trains.push(sound.cue)
  }
  assert.equal(trains.length, 3)
  assert.notEqual(trains[0], trains[1])
  assert.ok(proximity('rail', eye, 0) > 0.85)
  assert.equal(proximity('rail', eye, 8.4), 0)
  assert.equal(proximity('rail', ear(ANCHOR.standbyBRecv), 0), 0)
})

test('stationary listening has distinct variations and quiet gaps', () => {
  const mixer = track(),
    heard = []
  let end = -2
  for (let frame = 0; frame < 600; frame++) {
    const t = frame / 10
    const sound = mixer.update(t, ear(ANCHOR.plaza), model())
    if (!sound) continue
    assert.equal(sound.place, 'pool')
    assert.ok(t - end > 1)
    assert.notEqual(sound.cue, heard.at(-1))
    heard.push(sound.cue)
    end = t + cues[sound.cue][1]
  }
  assert.ok(heard.length >= 4)
})

test('the lift motor follows travel direction once per ride', () => {
  const score = track()
  const eye = consoleAt(7)
  for (const [t, ride] of [
    [0, 'lower'],
    [8, 'rise'],
  ]) {
    assert.equal(score.update(t, eye, model(), ride)?.cue, ride)
    for (let i = 1; i < 35; i++) assert.equal(score.update(t + i / 10, eye, model(), ride), undefined)
    score.update(t + 4, eye, model())
  }
})

test('the disk sampler needs a new model read and excludes street listeners', () => {
  const at = consoleAt(7)
  const score = track()
  const activity = model()
  activity.stats.blksRead = 5
  assert.equal(score.update(1, at, activity)?.place, 'disks')
  assert.notEqual(score.update(18, at, activity)?.place, 'disks')
  activity.stats.blksRead++
  assert.equal(score.update(34, at, activity)?.place, 'disks')
  assert.notEqual(track().update(38, { ...at, y: 1.7 }, activity)?.place, 'disks')
})

test('query pods have a short, local flyby cue and silent lock markers', () => {
  const ear = { x: 0, y: 1.7, z: 122 }
  const pod = { label: 'SQL request', pos: { ...ear, y: 6 } }
  const fleet = { locations: [pod], count: 1 }
  const next = () => track().update(9, ear, model(), undefined, fleet)
  assert.equal(next()?.place, 'flights')
  pod.label = 'Lock wait'
  assert.equal(next(), undefined)
  pod.label = 'Result'
  pod.pos.x = 18
  assert.equal(next(), undefined)
})

test('district emitters have distinct audio and hear all takes before any repeat', () => {
  const used = new Set()
  for (const source of Object.values(sources))
    for (const key of source.clips) {
      assert.ok(!used.has(key), key)
      used.add(key)
    }
  const score = track(),
    heard = new Set()
  for (let i = 0; i < sources.pool.clips.length; i++)
    heard.add(score.update(18 * i, ear(ANCHOR.plaza), model()).cue)
  assert.deepEqual(heard, new Set(sources.pool.clips))
})

test('approaching flights use the predicted closest point and never play from the floor above', () => {
  const here = { x: 0, y: 1.7, z: 0 }
  const moving = { label: 'SQL request', pos: { x: 9, y: 6, z: 0 }, velocity: { x: -20, y: 0, z: 0 } }
  const back = { ...moving, label: 'Buffer return', pos: { ...moving.pos, y: 12 } }
  const fleet = { count: 2, locations: [back, moving] }
  const event = passingFlight(here, fleet)
  assert.equal(event.kind, moving.label)
  assert.equal(event.approach, 0.45)
  assert.ok(event.near > 0.7)
  assert.equal(passingFlight({ ...here, y: -52 }, fleet), undefined)
  const cue = track()
  assert.equal(cue.update(0, here, model(), undefined, fleet).flight.kind, moving.label)
  assert.notEqual(cue.update(0.5, here, model(), undefined, fleet)?.place, 'flights')
  moving.velocity.x = 20
  assert.equal(passingFlight(here, fleet), undefined)
  moving.velocity.x = 0
  assert.equal(passingFlight(here, fleet), undefined)
})
test('each rendered pass has distinct motor audio, soft edges and headroom', () => {
  const sounds = new Set()
  for (const kind of Object.keys(engines)) {
    for (let take = 0; take < 2; take++) {
      const wave = renderPass(kind, take)
      assert.equal(wave.length, 1.48 * sampleRate)
      assert.ok(wave.every((x) => Number.isFinite(x) && Math.abs(x) < 0.65))
      assert.ok(Math.abs(wave[0]) < 0.001 && Math.abs(wave.at(-1)) < 0.001)
      assert.ok(wave.some((x) => Math.abs(x) > 0.1))
      sounds.add(wave[11000])
    }
  }
  assert.equal(sounds.size, 8)
})
