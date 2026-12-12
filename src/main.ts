import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-700.css'
import './style.css'
import { Vector3, MathUtils } from 'three'
import { buildCity } from './city'
import { Shift, cases, walkable, route } from './shift'
import { chime, footstep, audible, switchAudio } from './sound'

const el = (id: string) => document.getElementById(id)!
const world = el('world') as HTMLCanvasElement
const panel = el('panel')
const pad = el('pad'),
  stick = pad.firstElementChild as HTMLElement
const map = (el('map').firstElementChild as HTMLCanvasElement).getContext('2d')!
const saved = 'nightshift.v1'
let shift = new Shift()
let city: Awaited<ReturnType<typeof buildCity>>
let mode = 'loading',
  brief = 0,
  now = 0,
  quality = 1
const player = { x: 0, z: 38, yaw: 0, pitch: 0.038, height: 0, velocity: 0, stride: 0 }
const projection = new Vector3()
const keys = new Set<string>()
let turnId = -1,
  moveId = -1,
  tx = 0,
  ty = 0,
  mx = 0,
  my = 0
let returning = false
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
          misses: shift.misses,
          seconds: shift.seconds,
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
      !walkable(s.x, s.z)
    )
      return
    shift.index = s.index
    shift.misses = s.misses
    shift.seconds = s.seconds
    player.x = s.x
    player.z = s.z
    const p = route(player, shift.current)[5] ?? shift.current
    player.yaw = Math.atan2(player.x - p.x, player.z - p.z)
    returning = true
  } catch {}
}
function resetInput() {
  keys.clear()
  turnId = moveId = -1
  mx = my = 0
  stick.style.transform = ''
}
function setMode(next: string) {
  const old = mode
  mode = document.body.dataset.mode = next
  resetInput()
  el('overlay').hidden = ['play', 'loading', 'menu', 'film'].includes(mode)
  el('hud').hidden = mode !== 'play'
  if (mode !== 'play') {
    if (document.pointerLockElement) document.exitPointerLock()
  }
  if (mode === 'play') {
    if (old !== 'pause' && old !== 'help') brief = 7.5
    const c = shift.current
    el('mission').textContent = c.name
    el('number').textContent = 'Incident ' + zero(shift.index + 1) + ' / 05'
    el('go').textContent = 'Reach ' + c.area
    el('brief').innerHTML = '<small>Dispatch &nbsp; // &nbsp; ' + c.alarm + '</small>' + c.dispatch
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
const resume = () => setMode('play')
function pause() {
  if (mode !== 'play') return
  setMode('pause')
  modal(
    'Shift paused',
    'PGSimCity &nbsp; / &nbsp; ' + timer(),
    '<p>' +
      shift.current.dispatch +
      '</p><p>' +
      shift.count +
      ' of 5 incidents resolved · ' +
      shift.score +
      ' points</p>',
    [
      ['Resume', resume],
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
    <p>Follow the gold marker and the route on your map. Get within three metres of a numbered console to open it.</p>
    <dl><dt>W A S D / ↑ ↓</dt><dd>Move</dd><dt>Mouse / ← →</dt><dd>Look around</dd><dt>Shift / Space</dt><dd>Run / Jump</dd><dt>E / 1 2 3</dt><dd>Use terminal / Choose action</dd><dt>P / M / F</dt><dd>Pause / Sound / Fullscreen</dd></dl>
    <p>Click the street to lock your mouse, or drag to look. On touchscreens, use the left stick to move and swipe on the right to look.</p>
    <p>Diagnose each incident, then restore service. Each recovery is worth 200 points. A rejected action costs 25. Progress saves after each recovery.</p>
    <div class="meta">Simulated PostgreSQL 18 data · No live queries</div>`,
    [['Got it', back]],
  )
}
function fresh() {
  shift = new Shift()
  returning = false
  Object.assign(player, { x: 0, z: 38, yaw: 0, pitch: 0.038, height: 0, velocity: 0, stride: 0 })
  save()
  resume()
}
function finish() {
  setMode('complete')
  modal(
    'City online',
    'Shift complete &nbsp; / &nbsp; ' + timer(),
    `<p>The ticket windows are open. The last train is on the board. All five districts are back in service.</p>
  <h3>${shift.score} / 1000 points</h3><p>${shift.misses} rejected actions</p>
  <pre>${cases.map((c) => '✓ ' + c.area.padEnd(16) + c.restored).join('\n')}</pre>`,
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
      c.area + ' &nbsp; / &nbsp; +125 points',
      '<pre>' +
        c.alarm +
        '   →   ' +
        c.restored +
        '</pre><p>' +
        c.outcome +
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
  modal(
    c.name,
    '0' +
      (shift.index + 1) +
      ' &nbsp; / &nbsp; ' +
      c.area +
      ' &nbsp; / &nbsp; ' +
      (shift.phase ? '02 Restore' : '01 Diagnose'),
    `
    <pre>${step.evidence}</pre><p>${step.prompt}</p>
    ${step.options.map(([name], i) => '<button class="option ' + (i === wrong ? 'rejected' : '') + '"><kbd>' + (i + 1) + '</kbd><span>' + name + '</span></button>').join('')}
    ${reason ? '<p class="note" role="alert">−25 &nbsp; ' + reason + '</p>' : ''}
    <div class="meta">Simulation · ${shift.score} pts · ${shift.phase ? 'Diagnosis +75' : 'Select an action'}</div>`,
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
  panel.querySelectorAll<HTMLButtonElement>('.option').forEach((btn, i) => {
    btn.onclick = () => choose(i)
  })
  if (reason) panel.querySelector('.note')?.scrollIntoView({ block: 'nearest' })
}
function choose(i: number) {
  if (mode !== 'terminal' || shift.recovered) return
  const reason = shift.step.options[i]?.[1]
  if (shift.respond(i)) {
    chime(shift.recovered ? [330, 495, 660, 990] : [392, 523])
    terminal()
  } else if (reason) {
    chime([196, 147])
    terminal(reason, i)
  }
}
function nearby() {
  return Math.hypot(player.x - shift.current.x, player.z - shift.current.z) <= 3
}
function use() {
  if (mode === 'play' && nearby()) {
    chime([493, 621])
    terminal()
  }
}
function jump() {
  if (mode === 'play' && player.height === 0) player.velocity = 4.1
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
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode === 'play' && e.code === 'KeyP') pause()
    else if (mode === 'pause' || mode === 'restart' || (mode === 'terminal' && !shift.recovered)) resume()
    else if (mode === 'help') panel.querySelector('button')?.click()
  } else if (mode === 'play') {
    if (e.code === 'KeyE') use()
    if (e.code === 'Space') jump()
  } else if (mode === 'terminal' && /^Digit[123]$/.test(e.code)) {
    choose(+e.code.slice(-1) - 1)
  } else if (mode === 'menu' && e.code === 'Enter' && document.activeElement === document.body)
    el('start').click()
})
addEventListener('keyup', (e) => keys.delete(e.code))
// Pointer capture is optional. Browser UI, notifications and Esc can all take it away.
addEventListener('blur', resetInput)
document.addEventListener('visibilitychange', () => {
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
  if (mode === 'play' && document.pointerLockElement === world) look(e.movementX, e.movementY, 0.0023)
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
function simulate(dt: number) {
  const p = player
  shift.seconds += dt
  brief -= dt
  p.yaw += (down('ArrowLeft') - down('ArrowRight')) * dt * 2.1
  const dx = down('KeyD') - down('KeyA') + mx,
    dz = down('KeyW') - down('KeyS') + down('ArrowUp') - down('ArrowDown') - my
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(mx, my) > 0.82
  const v = (dt * (run ? 8.4 : 4.55)) / Math.max(1, Math.hypot(dx, dz))
  const x = p.x + v * (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw))
  const z = p.z - v * (dz * Math.cos(p.yaw) + dx * Math.sin(p.yaw))
  const ox = p.x,
    oz = p.z
  if (walkable(x, p.z)) p.x = x
  if (walkable(p.x, z)) p.z = z
  const old = p.stride
  p.stride += Math.hypot(ox - p.x, oz - p.z) * 2.75
  if (!p.height && Math.floor(old / Math.PI) !== Math.floor(p.stride / Math.PI)) footstep()
  p.velocity -= dt * 11.7
  p.height = Math.max(0, p.height + p.velocity * dt)
  if (!p.height) p.velocity = 0
}
function drawMap() {
  const t = shift.current
  map.setTransform(1, 0, 0, 1, 0, 0)
  map.clearRect(0, 0, 372, 372)
  map.translate(186, 186)
  map.scale(2.13, 2.13)
  map.translate(-player.x * 0.38, -player.z * 0.38)
  map.fillStyle = '#354752'
  for (let a = -48; a <= 48; a += 48) {
    map.fillRect(a - 9, -57, 18, 114)
    map.fillRect(-57, a - 9, 114, 18)
  }
  map.strokeStyle = '#ffcb61'
  map.lineWidth = 1.75
  const path = route(player, t)
  map.beginPath()
  map.moveTo(player.x, player.z)
  for (const p of path) map.lineTo(p.x, p.z)
  map.lineTo(t.x, t.z)
  map.stroke()
  for (const [i, c] of cases.entries()) {
    map.fillStyle = c === t ? '#ffb239' : i < shift.index ? '#69e7bb' : '#99b0ca'
    map.fillRect(c.x - 2.5, c.z - 2.5, 5, 5)
  }
  map.translate(player.x, player.z)
  map.rotate(-player.yaw)
  map.fillStyle = '#e9fbff'
  map.strokeStyle = '#0b1c2d'
  map.lineWidth = 1.1
  map.beginPath()
  map.moveTo(0, -7)
  map.lineTo(5, 5)
  map.lineTo(0, 3)
  map.lineTo(-5, 5)
  map.closePath()
  map.fill()
  map.stroke()
}
function hud() {
  const c = shift.current,
    p = player
  const close = nearby(),
    distance = Math.hypot(c.x - p.x, c.z - p.z)
  const beacon = el('beacon')
  el('brief').hidden = brief <= 0 || close
  el('use').hidden = !close
  beacon.hidden = close
  el('clock').textContent = timer() + '   •   ' + shift.score + ' PT'
  drawMap()
  if (close) return
  const delta = Math.atan2(c.x - p.x, p.z - c.z) + p.yaw
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
  projection.set(c.x, 2.8, c.z).project(city.camera)
  const edge = Math.abs(angle) > Math.PI / 2 || Math.abs(projection.x) > 0.85
  const x = edge ? Math.sign(angle) * 0.84 : projection.x
  beacon.style.left = 50 + x * 50 + '%'
  beacon.style.top = MathUtils.clamp(50 - projection.y * 50, 34, 83) + '%'
  el('meters').textContent =
    (edge && x < 0 ? '◀ ' : '') + Math.ceil(distance) + ' m' + (edge && x > 0 ? ' ▶' : '')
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
function draw() {
  if (mode === 'play') {
    const p = player
    cameraPose(p.x, 1.7 + p.height + (reduced ? 0 : Math.sin(p.stride) * 0.046), p.z, p.yaw, p.pitch, 70)
    hud()
  } else if (mode === 'menu' || mode === 'loading') {
    const portrait = innerWidth / innerHeight < 0.89
    const sway = reduced ? 0 : Math.sin(now * 0.22)
    if (portrait) cameraPose(0.23, 1.6, 40, -0.208 + sway * 0.026, 0.153, 73)
    else cameraPose(-1.48 + sway * 0.43, 1.48, 39 + sway * 0.21, 0.09, 0.136 + sway * 0.008, 57)
  }
  city.render(now, shift.count)
}
let previous = 0,
  frames = 0,
  total = 0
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
    if (++frames > 24) {
      if (total > 1.11 && quality > 0.57) {
        quality = Math.max(0.55, quality - 0.15)
        city.resize(quality)
      }
      frames = 0
      total = 0
    } else total += elapsed
  }
  requestAnimationFrame(frame)
}
async function init() {
  await Promise.all([
    document.fonts.load('800 80px "Barlow Condensed"'),
    document.fonts.load('500 20px "IBM Plex Mono"'),
  ])
  city = await buildCity(world)
  if (import.meta.env.DEV && film) {
    setMode('film')
    Object.assign(window, {
      studio: {
        city,
        cameraPose,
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
