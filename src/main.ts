import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-700.css'
import './style.css'
import { Vector3, MathUtils } from 'three'
import { graphics } from './performance'
import { buildCity } from './city'
import { Shift, cases, sites, budgets, spawn, type Point } from './shift'
import { move as traverse } from './navigation'
import { chime, footstep, audible, switchAudio } from './sound'

const el = (id: string) => document.getElementById(id)!
const world = el('world') as HTMLDivElement
let display: ReturnType<typeof graphics> | undefined
const panel = el('panel')
const pad = el('pad'),
  stick = pad.firstElementChild as HTMLElement
const map = (el('map').firstElementChild as HTMLCanvasElement).getContext('2d')!
const saved = 'nightshift.pg.v3'
let shift = new Shift()
let city: Awaited<ReturnType<typeof buildCity>>
let mode = 'loading',
  brief = 0,
  now = 0
const player = { ...spawn, floor: 0, height: 0, velocity: 0, stride: 0 }
const projection = new Vector3()
const keys = new Set<string>()
let turnId = -1,
  moveId = -1,
  tx = 0,
  ty = 0,
  mx = 0,
  my = 0
let returning = false,
  pulses = 0
const zero = (n: number) => String(n).padStart(2, '0')
const timer = () => zero(Math.floor(shift.seconds / 60)) + ':' + zero(Math.floor(shift.seconds % 60))
const film = import.meta.env.DEV && location.search.includes('film')
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
const mobile = matchMedia('(pointer:coarse)').matches

function save() {
  if (film) return
  try {
    if (shift.done) localStorage.removeItem(saved)
    else
      localStorage.setItem(
        saved,
        JSON.stringify({
          index: shift.index,
          pulses,
          misses: shift.misses,
          seconds: shift.seconds,
          restored: shift.restored,
          x: player.x,
          z: player.z,
        }),
      )
  } catch {}
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(saved) ?? 'null')
    if (
      !s ||
      !Number.isInteger(s.index) ||
      s.index < 1 ||
      s.index >= cases.length ||
      !Number.isFinite(s.seconds) ||
      !Number.isFinite(s.misses) ||
      !Number.isFinite(s.x) ||
      !Number.isFinite(s.z) ||
      !Array.isArray(s.restored) ||
      s.restored.length !== s.index ||
      !s.restored.every((x: unknown) => typeof x === 'string' && /^[a-z0-9. ]+$/i.test(x)) ||
      !sites.some((q) => Math.hypot(q.x - s.x, q.z - s.z) <= 3.05)
    )
      return
    pulses = Number.isInteger(s.pulses) ? s.pulses : 0
    shift = new Shift(s.index)
    shift.restored = s.restored
    shift.misses = s.misses
    shift.seconds = s.seconds
    player.x = s.x
    player.z = s.z
    player.floor = city.floor(player.x, player.z)
    const p = city.nav.route(player, shift.targetId)[5] ?? shift.current
    player.yaw = Math.atan2(player.x - p.x, player.z - p.z)
    returning = true
  } catch {}
}
function resetInput() {
  keys.clear()
  steering = false
  turnId = moveId = -1
  mx = my = 0
  stick.style.transform = ''
}
function setMode(next: string) {
  display?.reset()
  const old = mode
  mode = document.body.dataset.mode = next
  resetInput()
  el('overlay').hidden = ['play', 'loading', 'menu', 'film'].includes(mode)
  el('hud').hidden = mode !== 'play'
  if (mode !== 'play') {
    city?.path.clear()
    if (document.pointerLockElement) document.exitPointerLock()
  }
  if (mode === 'play') {
    if (old !== 'pause' && old !== 'help') brief = 7.5
    const c = shift.current
    el('mission').textContent = c.name
    el('number').textContent = 'Incident ' + zero(shift.index + 1) + ' / 05'
    el('go').textContent = 'Reach ' + shift.target.area
    el('brief').innerHTML =
      '<small>Dispatch &nbsp; // &nbsp; ' +
      (shift.targetId >= 5 ? 'Trace found' : shift.alarm) +
      '</small>' +
      shift.dispatch
    if (!mobile && !film && !document.pointerLockElement) {
      try {
        world.requestPointerLock?.()?.catch(() => {})
      } catch {}
    }
  }
}
function modal(title: string, label: string, body: string, actions: [string, () => void][]) {
  panel.innerHTML =
    '<small>' + label + '</small><h2 id="heading">' + title + '</h2>' + body + '<div class="actions"></div>'
  actions.forEach(([name, run], i) => {
    const btn = document.createElement('button')
    btn.className = i ? 'secondary' : 'primary'
    btn.textContent = name
    btn.onclick = run
    panel.lastElementChild!.append(btn)
  })
  panel.scrollTop = 0
  panel.querySelector('button')?.focus({ preventScroll: true })
}
let leg = -1
const departure = { ...player }
const resume = () => {
  if (shift.targetId !== leg) {
    leg = shift.targetId
    Object.assign(departure, player)
  }
  setMode('play')
}
function returnToRoute() {
  Object.assign(player, departure, { height: 0, velocity: 0, pitch: 0.035 })
  const next = city.nav.route(player, shift.targetId, 6)[5] ?? shift.target
  player.yaw = Math.atan2(player.x - next.x, player.z - next.z)
  city.path.reset()
  if (wide) toggleMap()
  resume()
}
function pause() {
  if (mode !== 'play') return
  setMode('pause')
  modal(
    'Shift paused',
    'PGSimCity &nbsp; / &nbsp; ' + timer(),
    '<p>' +
      shift.dispatch +
      '</p><p>' +
      shift.count +
      ' of 5 incidents resolved · ' +
      shift.score +
      ' points</p>',
    [
      ['Resume', resume],
      ['Back to route', returnToRoute],
      ['Controls', help],
      ['Restart', restart],
    ],
  )
}
function restart() {
  setMode('restart')
  modal('Restart shift?', 'Dispatch', '<p>Your saved checkpoint and score will be cleared.</p>', [
    ['Keep playing', resume],
    ['Restart', fresh],
  ])
}
function help() {
  const back = mode === 'menu' || mode === 'loading' ? () => setMode(city ? 'menu' : 'loading') : resume
  setMode('help')
  modal(
    'How to play',
    'PGSimCity / Night Shift',
    `
    <p>Follow the gold route. Tap the map or press Tab for an overview. Hold R to follow the route on foot. Press Space or tap ↑ as a blue gate turns green for a speed boost. Use each console within three metres.</p>
    <dl><dt>W A S D / ↑ ↓</dt><dd>Move</dd><dt>Mouse / ← →</dt><dd>Look around</dd><dt>Shift / Space</dt><dd>Run / Jump</dd><dt>E / 1 2 3</dt><dd>Use terminal / Choose action</dd><dt>G / FPS</dt><dd>Auto, Fast or Ultra graphics</dd><dt>P / M / F</dt><dd>Pause / Sound / Fullscreen</dd></dl>
    <p>Press Q or tap Traffic to label nearby flights. Blue pods carry sampled SQL requests, green pods bring results back and red pods hover at blocked backends. The flight time is illustrative.</p>
    <p>Click the street to lock your mouse, or drag to look. On touchscreens, use the left stick to move and swipe on the right to look.</p>
    <p>Diagnose each incident, then restore service. Each recovery is worth 200 points. A rejected action costs 25. Progress saves after each recovery.</p>
    <div class="meta">PGSimCity · PostgreSQL 18 model · No SQL execution</div>`,
    [['Got it', back]],
  )
}
function fresh() {
  shift = new Shift()
  leg = -1
  city.path.reset()
  pulses = 0
  returning = false
  Object.assign(player, { ...spawn, floor: 0, height: 0, velocity: 0, stride: 0 })
  player.floor = city.floor(player.x, player.z)
  save()
  resume()
}
function finish() {
  setMode('complete')
  modal(
    'City online',
    'Shift complete &nbsp; / &nbsp; ' + timer(),
    `<p>All five model checks passed. The last train is on the board.</p>
  <h3>${shift.score} / 1000 points</h3><p>${shift.misses} rejected action${shift.misses === 1 ? '' : 's'} · ${pulses} boost${pulses === 1 ? '' : 's'}</p>
  <pre>${cases.map((c, i) => '✓ ' + c.area.padEnd(18) + shift.restored[i]).join('\n')}</pre>`,
    [
      ['Play again', fresh],
      [
        'Title screen',
        () => {
          location.reload()
        },
      ],
    ],
  )
}
function terminal(reason = '', wrong = -1) {
  setMode('terminal')
  const c = shift.current
  if (shift.recovered) {
    modal(
      'Service restored',
      shift.target.area + ' &nbsp; / &nbsp; +125 points',
      '<pre>' +
        shift.alarm +
        '   →   ' +
        shift.restored[shift.index] +
        '</pre><p>' +
        shift.outcome +
        '</p><div class="meta">Simulated result · ' +
        shift.score +
        ' points</div>',
      [
        [
          shift.index === 4 ? 'End shift' : 'Next incident',
          () => {
            shift.advance()
            save()
            if (shift.done) {
              finish()
              return
            }
            resume()
          },
        ],
      ],
    )
    return
  }
  const step = shift.step
  const sample = shift.needSample
  const lab = shift.inLab
  const controls = sample
    ? '<button id="observe" class="option"><kbd>E</kbd>Take second sample &nbsp; +5 model seconds</button>'
    : lab
      ? '<div id="bench">' +
        budgets
          .map(
            (mb) =>
              '<button data-budget="' +
              mb +
              '" class="' +
              (mb === shift.lab?.mb ? 'tested' : '') +
              '">' +
              mb +
              ' MB</button>',
          )
          .join('') +
        '</div><div id="result" aria-live="polite">' +
        shift.trialReport +
        '</div>'
      : ''
  modal(
    c.name,
    '0' +
      (shift.index + 1) +
      ' &nbsp; / &nbsp; ' +
      shift.target.area +
      ' &nbsp; / &nbsp; ' +
      (shift.phase ? '02 Restore' : '01 Diagnose'),
    `
    <pre>${step.evidence}</pre><p>${sample ? 'The first reading is in. Take a second sample to see which values moved.' : step.prompt}</p>
    ${controls}
    ${sample ? '' : step.options.map(([name], i) => '<button class="option ' + (i === wrong ? 'rejected' : '') + '"><kbd>' + (i + 1) + '</kbd><span>' + (lab ? name.replace('4MB', (shift.lab?.mb ?? 1) + 'MB') : name) + '</span></button>').join('')}
    ${reason ? '<p class="note" role="alert">−25 &nbsp; ' + reason + '</p>' : ''}
    <div class="meta">PGSimCity model · ${shift.score} pts · ${shift.phase ? 'Diagnosis +75' : 'Select an action'}</div>`,
    [
      [
        'Back to street',
        () => {
          resume()
          brief = 0
        },
      ],
    ],
  )
  if (sample) {
    el('observe').onclick = () => {
      shift.observe()
      chime([390, 520])
      terminal()
    }
    return
  }
  panel.querySelectorAll<HTMLButtonElement>('[data-budget]').forEach((btn) => {
    btn.onclick = () => {
      shift.benchmark(Number(btn.dataset.budget))
      chime(shift.lab?.files ? [248, 190] : [390, 510])
      terminal()
    }
  })
  panel.querySelectorAll<HTMLButtonElement>('.option').forEach((btn, i) => {
    btn.onclick = () => choose(i)
  })
  if (reason) panel.querySelector('.note')?.scrollIntoView({ block: 'nearest' })
}
function choose(i: number) {
  if (mode !== 'terminal' || shift.recovered) return
  if (shift.needSample) return
  if (shift.inLab && i === 0 && (!shift.lab || shift.lab.files || shift.lab.mb > 4)) {
    if (!shift.lab) {
      el('result').textContent = 'Choose a budget above to run a 12-second test first.'
      return
    }
    shift.misses++
    terminal(
      shift.lab.files
        ? 'The plan is still spilling. Test a higher budget.'
        : 'That works, but a smaller budget avoids spills too. Try a lower setting.',
      0,
    )
    return
  }
  const oldTarget = shift.targetId
  const reason = shift.step.options[i]?.[1]
  if (shift.respond(i)) {
    chime(shift.recovered ? [330, 495, 660, 990] : [392, 523])
    if (shift.targetId !== oldTarget) {
      resume()
      return
    }
    terminal()
  } else if (!reason) {
    terminal('The recovery check did not pass. The model has reset this incident.')
  } else if (reason) {
    chime([196, 147])
    terminal(reason, i)
  }
}
function nearby() {
  return (
    Math.hypot(player.x - shift.target.x, player.z - shift.target.z) <= 3 &&
    Math.abs(player.floor - city.stations[shift.targetId].group.position.y) < 1.4
  )
}
function use() {
  if (mode === 'play' && nearby()) {
    chime([493, 621])
    terminal()
  }
}
function jump() {
  if (mode === 'play' && city.path.fire(shift.seconds)) {
    pulses++
    chime([440, 660, 880])
    return
  }
  if (mode === 'play' && player.height === 0) player.velocity = 6.3
}

function sound() {
  switchAudio()
  el('wave').setAttribute('d', audible ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'm16 10 5 5m0-5-5 5')
  el('sound').setAttribute('aria-label', audible ? 'Mute audio' : 'Turn on audio')
}
function full() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => {})
}
if (!document.fullscreenEnabled) el('full').hidden = true
el('start').onclick = () => {
  if (returning) resume()
  else fresh()
}
el('fresh').onclick = fresh
el('help').onclick = help
el('sound').onclick = sound
el('full').onclick = full
el('pause').onclick = pause
el('use').onclick = use
el('jump').onpointerdown = jump

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (mode === 'play' && e.code === 'Tab') {
    e.preventDefault()
    if (!e.repeat) toggleMap()
    return
  }
  if (e.code === 'Tab' && !el('overlay').hidden) {
    const buttons = panel.querySelectorAll('button')
    if (e.shiftKey && document.activeElement === buttons[0]) {
      e.preventDefault()
      buttons[buttons.length - 1].focus()
    } else if (!e.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
      e.preventDefault()
      buttons[0].focus()
    }
  }
  if (mode === 'play' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
    e.preventDefault()
  if (e.repeat) return
  keys.add(e.code)
  if (e.code === 'KeyM') sound()
  if (e.code === 'KeyF') full()
  if (e.code === 'KeyG' && (mode === 'menu' || mode === 'play')) el('fps').click()
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode === 'play' && e.code === 'KeyP') pause()
    else if (mode === 'pause' || mode === 'restart' || (mode === 'terminal' && !shift.recovered)) resume()
    else if (mode === 'help') panel.querySelector('button')?.click()
  } else if (mode === 'play') {
    if (e.code === 'KeyQ') scope.click()
    if (e.code === 'KeyE') use()
    if (e.code === 'Space') jump()
  } else if (mode === 'terminal' && shift.needSample && e.code === 'KeyE') {
    el('observe').click()
  } else if (mode === 'terminal' && /^Digit[123]$/.test(e.code)) {
    choose(+e.code.slice(-1) - 1)
  } else if (mode === 'menu' && e.code === 'Enter' && document.activeElement === document.body)
    el('start').click()
})
addEventListener('keyup', (e) => keys.delete(e.code))
// Pointer capture is optional. Browser UI, notifications and Esc can all take it away.
addEventListener('blur', resetInput)
document.addEventListener('visibilitychange', () => {
  display?.reset()
  resetInput()
  previous = performance.now()
})
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === world && mode !== 'play') document.exitPointerLock()
})
function look(dx: number, dy: number, speed: number) {
  player.yaw -= dx * speed
  player.pitch = MathUtils.clamp(player.pitch - dy * speed, -1.27, 1.36)
}
document.addEventListener('mousemove', (e) => {
  if (mode === 'play' && document.pointerLockElement === world) look(e.movementX, e.movementY, 0.0022)
})
world.onpointerdown = (e) => {
  if (mode !== 'play' || document.pointerLockElement) return
  if (e.pointerType === 'mouse') world.requestPointerLock?.()?.catch(() => {})
  world.setPointerCapture(e.pointerId)
  turnId = e.pointerId
  tx = e.clientX
  ty = e.clientY
}
world.onpointermove = (e) => {
  if (mode === 'play' && !document.pointerLockElement && turnId === e.pointerId) {
    look(e.clientX - tx, e.clientY - ty, 0.005)
    tx = e.clientX
    ty = e.clientY
  }
}
pad.onpointerdown = (e) => {
  moveId = e.pointerId
  pad.setPointerCapture(moveId)
  move(e)
}
function move(e: PointerEvent) {
  if (moveId !== e.pointerId) return
  const r = pad.getBoundingClientRect(),
    x = e.clientX - r.left - r.width / 2,
    y = e.clientY - r.top - r.height / 2
  const len = Math.max(36, Math.hypot(x, y))
  mx = x / len
  my = y / len
  stick.style.transform = 'translate(' + mx * 30 + 'px,' + my * 30 + 'px)'
}
pad.onpointermove = move
function release(e: PointerEvent) {
  if (e.pointerId === turnId) turnId = -1
  if (e.pointerId === moveId) {
    mx = my = 0
    moveId = -1
    stick.style.transform = ''
  }
}
addEventListener('pointerup', release)
addEventListener('pointercancel', release)
const down = (code: string) => Number(keys.has(code))
let wide = false
let points: Point[] = []
function toggleMap() {
  wide = !wide
  el('map').classList.toggle('wide', wide)
}
el('map').onclick = toggleMap
let steering = false
el('guide').onpointerdown = (e) => {
  e.preventDefault()
  steering = true
  el('guide').setPointerCapture(e.pointerId)
}
el('guide').onlostpointercapture = () => (steering = false)
function simulate(dt: number) {
  const p = player
  shift.seconds += dt
  brief -= dt
  p.yaw += (down('ArrowLeft') - down('ArrowRight')) * dt * 2.1
  const dx = down('KeyD') - down('KeyA') + mx,
    dz = down('KeyW') - down('KeyS') + down('ArrowUp') - down('ArrowDown') - my
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(mx, my) > 0.82
  const speed = city.path.boost(shift.seconds) ? 23 : 13.5
  const v = (dt * (run || speed > 14 ? speed : 6.3)) / Math.max(1, Math.hypot(dx, dz))
  const x = p.x + v * (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw))
  const z = p.z - v * (dz * Math.cos(p.yaw) + dx * Math.sin(p.yaw))
  const ox = p.x,
    oz = p.z
  if ((keys.has('KeyR') || steering) && !nearby() && !dx && !dz) {
    const route = city.nav.route(p, shift.targetId, 6)
    const next = route[1] ?? shift.target
    const ahead = route[5] ?? shift.target
    const yaw = Math.atan2(p.x - ahead.x, p.z - ahead.z)
    const change = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw))
    p.yaw += change * Math.min(1, dt * 6)
    p.pitch += (0.035 - p.pitch) * dt * 4
    const f = Math.min(1, (dt * speed) / Math.max(0.01, Math.hypot(next.x - p.x, next.z - p.z)))
    traverse(city.collision, p, p.x + f * (next.x - p.x), p.z + f * (next.z - p.z), dt)
  } else traverse(city.collision, p, x, z, dt)
  const old = p.stride
  p.stride += Math.hypot(ox - p.x, oz - p.z) * 1.49
  if (!p.height && Math.floor(old / Math.PI) !== Math.floor(p.stride / Math.PI)) footstep()
}
let routeX = NaN,
  routeZ = NaN,
  routeId = -1,
  lastYaw = NaN,
  lastX = NaN,
  lastZ = NaN,
  lastWide = false,
  mapDirty = true
function hud() {
  const c = shift.target,
    p = player
  const close = nearby(),
    distance = Math.hypot(c.x - p.x, c.z - p.z)
  const beacon = el('beacon')
  el('brief').hidden = brief <= 0 || close
  el('use').hidden = !close
  beacon.hidden = close
  const clock = timer() + '   •   ' + shift.score + ' PT'
  if (el('clock').textContent !== clock) el('clock').textContent = clock
  const xCell = Math.round(p.x),
    zCell = Math.round(p.z)
  if (routeX !== xCell || routeZ !== zCell || routeId !== shift.targetId) {
    points = city.nav.route(p, shift.targetId)
    routeX = xCell
    routeZ = zCell
    routeId = shift.targetId
    mapDirty = true
  }
  if (
    mapDirty ||
    wide !== lastWide ||
    p.yaw !== lastYaw ||
    Math.abs(lastX - p.x) + Math.abs(lastZ - p.z) > 0.2
  ) {
    city.nav.draw(map, p, shift.targetId, points, wide)
    lastWide = wide
    lastX = p.x
    lastZ = p.z
    lastYaw = p.yaw
    mapDirty = false
  }
  if (close) city.path.clear()
  else city.path.update(p, points, shift.targetId, shift.seconds)
  const boost = el('boost')
  boost.hidden = close || (!city.path.ready && !city.path.boost(shift.seconds))
  boost.textContent = city.path.ready
    ? mobile
      ? 'Tap ↑ to boost'
      : 'SPACE  /  Boost now'
    : '»  SPEED BOOST  × ' + pulses
  el('guide').hidden = close
  if (close) return
  const target = points.length > 18 ? points[13] : c
  const delta = Math.atan2(target.x - p.x, p.z - target.z) + p.yaw
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
  projection
    .set(
      target.x,
      target === c ? city.stations[shift.targetId].group.position.y + 3.4 : p.floor + 1.2,
      target.z,
    )
    .project(city.camera)
  const edge = Math.abs(angle) > Math.PI / 2 || Math.abs(projection.x) > 0.85
  const x = edge ? Math.sign(angle) * 0.84 : projection.x
  beacon.style.left = 50 + x * 50 + '%'
  beacon.style.top = MathUtils.clamp(50 - projection.y * 50, 34, 83) + '%'
  el('meters').textContent =
    (edge && x < 0 ? '◀ ' : '') +
    Math.ceil(Math.max(distance, points.length + 1)) +
    ' m' +
    (edge && x > 0 ? ' ▶' : '')
}
function cameraPose(x: number, y: number, z: number, yaw: number, pitch: number, fov: number, roll = 0) {
  const cam = city.camera
  cam.position.set(x, y, z)
  cam.rotation.set(pitch, yaw, roll, 'YXZ')
  if (cam.fov !== fov) {
    cam.fov = fov
    cam.updateProjectionMatrix()
  }
  cam.updateMatrixWorld()
}
const scope = el('scope')
let reading = false
scope.onclick = () => {
  reading = !reading
  scope.setAttribute('aria-pressed', String(reading))
  chime(reading ? [520, 730] : [520, 350])
}
const tags = Array.from({ length: 4 }, () => el('tracks').appendChild(document.createElement('span')))
const seen = new Vector3()
function flightLabels() {
  let shown = 0
  const { camera, flights } = city
  if (reading && !wide) {
    for (let i = 0; i < flights.count && shown < tags.length; i++) {
      const p = flights.locations[i]
      if (p.pos.distanceToSquared(camera.position) > 72 * 72) continue
      seen.copy(p.pos).project(camera)
      if (seen.z > 1 || seen.z < 0 || Math.abs(seen.x) > 0.77 || Math.abs(seen.y) > 0.68) continue
      const x = ((1 + seen.x) * innerWidth) / 2,
        y = ((1 - seen.y) * innerHeight) / 2
      let overlap = false
      for (let j = 0; j < shown; j++)
        if (
          Math.abs(x - parseFloat(tags[j].style.left)) < 180 &&
          Math.abs(y - parseFloat(tags[j].style.top)) < 48
        )
          overlap = true
      if (overlap || city.nav.obstructed(camera.position, p.pos)) continue
      const tag = tags[shown++]
      tag.hidden = false
      tag.textContent = p.label + '  /  ' + p.pid
      tag.style.color = '#' + p.color.toString(16).padStart(6, '0')
      tag.style.top = y + 'px'
      tag.style.left = x + 'px'
    }
  }
  for (let i = shown; i < tags.length; i++) tags[i].hidden = true
  el('legend').hidden = !reading || wide
}
function draw() {
  if (mode === 'play') {
    const p = player
    cameraPose(
      p.x,
      p.floor + 1.7 + p.height + (reduced ? 0 : Math.sin(p.stride) * 0.035),
      p.z,
      p.yaw,
      p.pitch,
      70,
    )
    hud()
  } else if (mode === 'menu' || mode === 'loading') {
    const portrait = innerWidth / innerHeight < 0.89
    const sway = reduced ? 0 : Math.sin(now * 0.22)
    if (portrait) cameraPose(0, 1.3, -176, Math.PI - 0.09 + sway * 0.05, 0.24, 81)
    else cameraPose(1.5 + sway * 1.25, 1.72, -176, Math.PI + 0.314 + sway * 0.024, 0.135, 63)
  }
  city.render(now, shift.count, shift.targetId, mode === 'menu' || mode === 'loading')
  if (mode === 'play') flightLabels()
}
let previous = 0
function frame(t: number) {
  const elapsed = (t - previous) * 0.001
  previous = t
  if (!document.hidden && (mode === 'play' || mode === 'menu')) {
    let dt = Math.min(elapsed, 0.12)
    now += dt
    if (mode === 'play') {
      while (dt > 0) {
        const tick = Math.min(dt, 0.02)
        simulate(tick)
        dt -= tick
      }
    }
    draw()
    display?.frame(t)
  }
  requestAnimationFrame(frame)
}
async function init() {
  await Promise.all([
    document.fonts.load('800 80px "Barlow Condensed"'),
    document.fonts.load('500 20px "IBM Plex Mono"'),
  ])
  const viewport = world.appendChild(document.createElement('div'))
  viewport.id = 'viewport'
  city = await buildCity(viewport, film)
  if (!film) display = graphics(city.gfx, viewport, el('fps'))
  player.floor = city.floor(spawn.x, spawn.z)
  if (import.meta.env.DEV && film) {
    setMode('film')
    const { createLens } = await import('./lens')
    Object.assign(window, {
      studio: {
        city,
        cameraPose,
        lens: () => createLens(city.gfx, city.collision),
        player,
        shift,
        draw,
        at: (t: number) => {
          now = t
          draw()
        },
        simulate,
        terminal,
        choose,
        use,
        setMode,
        advance: () => shift.advance(),
        menu: () => setMode('menu'),
        play: resume,
      },
    })
    return
  }
  load()
  const start = el('start') as HTMLButtonElement
  now = 1.25
  draw()
  await new Promise(requestAnimationFrame)
  start.disabled = false
  start.children[0].textContent = returning ? 'Resume shift' : 'Start shift'
  el('fresh').hidden = !returning
  if (mode === 'loading') setMode('menu')
  previous = performance.now()
  requestAnimationFrame(frame)
}
init().catch((e) => {
  console.error(e)
  setMode('error')
  modal(
    'City offline',
    'Connection interrupted',
    '<p>Use a WebGL 2 browser with hardware acceleration enabled and check your connection.</p>',
    [['Try again', () => location.reload()]],
  )
})
