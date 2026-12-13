import { gate, withinYard, stops } from './contest'
import { whisperTurn } from './whispers'
import { readMarker, souvenir } from './contestUI'
import { gardenStart } from './navigation'
import { circuit, type Flow } from './circuit'
import { streetAim, Trip } from './streetInput'
import { departure as expressState, railZ } from './rail'
import { stationLayout, stationLens, signalColor } from './stationView'
import { instrument } from './telemetry'
import { acceptQuery } from './commitQuery'
import { mountWorkstation, mux, muxKey, openStreetLab } from './workstation'
import { station, crewNote } from './radio/player'
import type { Reaction } from './radio'
import { footing, type Surface } from './footing'
import { Swim, DiveLog, inPool, inBasin, poolReading, poolStart } from './pool'
import { streetAt } from './streets'
import type { Loader } from './boot'
import { brief as agentBrief } from './consult'
import { openDesk, deskOpen, resetDesk, consoleEvidence } from './desk'
import { paintSpeaker, watchSpeaker } from './audioDevice'
import { cast, conversation, greeting, linesFor, script, type Campaign, type Turn } from './dialogue'
import { campaigns, checkpoint, saveKey, initialCampaign, linkedMission, makeRun } from './missions'
import { labResult } from './labResults'
import { explainer, firstNote, missionNotes, streetNote, unlock } from './explainers'
import { notes } from './fieldNotes'
import { difficultyFrom, levelName, levelPicker, type Difficulty } from './difficulty'
import { Attempt, advice, countdown, graded, guide, ticketHint } from './attempt'
import { welcome, deskTabs, tabs, requestText, type Topic } from './briefing'
import { missionBoard } from './missionBoard'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-700.css'
import './style.css'
import './launch.css'
import './briefing.css'
import { Vector3, MathUtils } from 'three'
import { fieldDisplay } from './surgeView'
import { chapters } from './study'
import {
  lowerDock,
  storageReading,
  ServiceLift,
  inStair,
  dockAt,
  topDock,
  shaft,
  rise,
  bottom,
} from './descent'
import { Climb } from './climb'
import { graphics } from './performance'
import { buildCity } from './city'
import { Recovery } from './recovery'
import { recoveryView } from './recoveryView'
import { Shift, cases, budgets, spawn, storageSite, type Point } from './shift'
import { move as traverse } from './navigation'
import {
  chime,
  footstep,
  waterSound,
  passingStep,
  footstepsOn,
  ambienceOn,
  toggleLayer,
  audible,
  switchAudio,
  wakeAudio,
  hearCity,
  quietCity,
  departTrain,
  loadCityAudio,
  voice,
  stopVoice,
  trailerAudio,
  spoken,
  toggleSpeech,
  prepareVoice,
  voiceLevel,
} from './sound'

const el = (id: string) => document.getElementById(id)!
const world = el('world') as HTMLDivElement
let display: ReturnType<typeof graphics> | undefined
const panel = el('panel')
const ticket = el('ticket') as HTMLDialogElement
panel.addEventListener(
  'toggle',
  (event) => {
    const item = event.target
    if (item instanceof HTMLDetailsElement && item.open && item.matches('.explainer')) {
      // A report can contain every incident. Escape should always close the visible one.
      panel.querySelectorAll<HTMLDetailsElement>('.explainer[open]').forEach((other) => {
        if (other !== item) other.open = false
      })
      item.scrollIntoView({ block: 'start' })
    }
  },
  true,
)
const pad = el('pad'),
  stick = pad.firstElementChild as HTMLElement
const map = (el('map').firstElementChild as HTMLCanvasElement).getContext('2d')!
const search = new URLSearchParams(location.search)
const visitPool = search.has('pool')
const visitGarden = search.has('graveyard') && !visitPool
const sqlEntry = () => search.has('sql') && !visitPool && !visitGarden && pg19 && shift.single
let gardenStop = -1
const destinationId = () => (gardenStop < 0 ? shift.targetId : gardenStart + gardenStop)
const destination = () => (gardenStop < 0 ? shift.target : stops[gardenStop])
let difficulty = difficultyFrom(search)
function campaignSettings(campaign: Campaign) {
  const route = campaigns[campaign]
  return {
    campaign,
    pg19: campaign === 'pg19',
    rush: campaign === 'rush',
    advanced: campaign !== 'classic',
    saved: saveKey(campaign, difficulty),
    total: route.list.length,
    routeName: route.title,
  }
}
let { campaign, pg19, rush, advanced, saved, total, routeName } = campaignSettings(initialCampaign(search))
let shift: Shift | Recovery = makeRun(
  campaign,
  linkedMission(search, campaign) ?? (visitPool ? 0 : undefined),
)
let attempt = new Attempt(campaign, shift, difficulty)
let retries = 0
let firstConsole: typeof player | undefined
let failure = ''
const swim = new Swim()
const climb = new Climb()
const lift = new ServiceLift()
let liftChoice: boolean | undefined
const toStorage = () => destinationId() === storageSite
const viaLift = () => liftChoice ?? (!toStorage() || !pg19)
const changeLevel = () =>
  !lift.moving && !inStair(player) && (toStorage() ? player.floor >= -5 : player.floor < -5)
function switchAccess() {
  if (!changeLevel()) return
  liftChoice = !viaLift()
  routeId = -1
  city.path.reset()
}
el('transfer').onclick = switchAccess
document.title = routeName + ' • PGSimCity Night Shift'
if (!pg19) {
  el('menu').querySelector('.eyebrow')!.innerHTML = '<i></i> NIGHT SHIFT &nbsp; / &nbsp; ' + routeName
  if (advanced) {
    document.body.classList.add('advanced')
    el('menu').querySelector('h1')!.innerHTML = rush
      ? '<span>Rush</span><span>Hour</span>'
      : '<span>Recovery</span><span>Lab</span>'
  }
}
let city: Awaited<ReturnType<typeof buildCity>>
let theme: Loader['theme']
let mode = 'loading',
  brief = 0,
  now = 0
const player = { ...spawn, floor: 0, height: 0, velocity: 0, stride: 0 }
const projection = new Vector3()
const keys = new Set<string>()
const trip = new Trip()
let dragged = false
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

let speaker = -1
let relay = 0
let broadcast = ''
let reply: Reaction | undefined
const radioStation = station(el('brief'))
function tuneIn(host?: number) {
  if (mode !== 'play' || film) return
  if (radioStation.active) return radioStation.off()
  if (wide) toggleMap()
  brief = 0
  stopVoice()
  radioStation.play(host)
}
const fieldButton = el('fieldRun') as HTMLButtonElement
const field = fieldDisplay(fieldButton)
function rehearsal() {
  if (gardenStop >= 0) return
  if (!(shift instanceof Recovery) || !shift.pg19 || shift.phase !== 1 || shift.study.step) return
  if (shift.index === 0) return shift.study.surge
  if (shift.index === 1) return shift.study.scanner
}
function reserve() {
  if (mode !== 'play' || wide) return
  const run = rehearsal()
  if (!run) return
  if (!run.press()) {
    if (run.state !== 'won') return
    setMode('streetNotes')
    modal(
      shift.index === 0 ? 'Three surges cleared' : 'Trace unlocked',
      'PG19 Study · Street challenge',
      streetNote(shift.index),
      [['Back to street', resume]],
    )
    panel.querySelector<HTMLDetailsElement>('.explainer')!.open = true
    return
  }
  radioStation.off()
  brief = 0
  stopVoice()
  chime(run.state === 'lost' ? [233, 185] : run.state === 'won' ? [330, 495, 660, 831] : [392, 587])
}
fieldButton.onclick = reserve
function saveAttempt(misses: number) {
  if (shift.misses > misses) reply = shift.phase ? 'wrongB' : 'wrongA'
  if (!attempt.protect(misses, relay === 1)) return false
  relay = 2
  chime([880, 590])
  return true
}
function endAttempt(reason: string) {
  failure = reason
  setMode('failed')
  const tip = attempt.gate?.current.hint ?? advice(campaign, shift.index, shift.phase)
  modal(
    'Incident failed',
    routeName + ' / ' + shift.current.name,
    '<div class="postmortem"><small>' +
      (attempt.timedOut ? 'Time expired' : 'Last decision') +
      ' · ' +
      shift.target.area +
      '</small><p>' +
      reason +
      '</p></div>' +
      '<p><strong>Next try</strong> · ' +
      tip +
      '</p><div class="meta">' +
      (attempt.timedOut
        ? 'Console time ran out.'
        : attempt.limit === 1
          ? 'Last chance used.'
          : 'All ' + attempt.limit + ' chances used.') +
      ' Retry at the first console with the same evidence. Earlier incidents and points stay safe.</div>',
    [
      ['Retry incident', retryMission],
      ['Choose mission', () => chooseMission()],
    ],
  )
}
function retryMission() {
  retries++
  shift = attempt.retry()
  attempt = new Attempt(campaign, shift, difficulty)
  climb.reset()
  lift.reset()
  liftChoice = undefined
  swim.reset()
  Object.assign(player, firstConsole)
  leg = routeId = -1
  mapDirty = true
  broadcast = ''
  brief = 0
  city.path.reset()
  for (const station of city.stations) station.assign('', '')
  if (advanced)
    city.stations[shift.targetId].assign(
      shift.current.name + ' / ' + shift.alarm,
      zero(shift.index + 1) + 'A',
    )
  // Restore the opening console and its street position, even after failing at stop two.
  Object.assign(departure, player)
  reply = 'retry'
  terminal()
}
function leaveTalk() {
  stopVoice()
  city.staff.talk(-1)
  speaker = -1
  city.staff.speaking(0)
  playDialogue = updateVoiceControls = () => {}
  resume()
  brief = 0
}
const met = new Set<number>()
const heard = new Set<string>()
let chat: ReturnType<typeof conversation>
let playDialogue = () => {}
let updateVoiceControls = () => {}
let lastNearby = -1
function talk(turn?: Turn) {
  if (mode === 'play') {
    speaker = city.staff.nearest(player)
    if (speaker < 0 || climb.moving || lift.moving) return
    const id = city.staff.actors[speaker].id
    chat = conversation(id, campaign, shift.index, shift.phase, met.has(id), heard)
    met.add(id)
    setMode('dialogue')
  }
  if (mode !== 'dialogue') return
  const id = city.staff.actors[speaker].id
  const { clip: key, prompt } = turn ?? chat.hello
  const { actor, text } = script[key]
  deskActor = actor
  const radio = id !== actor || key === chat.dispatch.clip
  const [name, role] = cast[actor]
  const book = city.garden.register
  const secret = whisperTurn(id, key, chat.hello.clip, book.total > 0)
  const options = chat.choices(key)
  if (secret?.kind === 'question') options.splice(0, options.length, ...secret.choices)
  if (secret?.kind === 'cue') options.push(...secret.choices)
  if (secret?.kind === 'reward') book.record(secret.index, true)
  if (key !== chat.report.clip && secret?.kind !== 'question' && secret?.kind !== 'reward')
    options.push({ ...chat.report, read: heard.has(chat.report.clip) })
  modal(
    name,
    role + (radio ? ' · Radio' : ' · In person'),
    (prompt ? '<div class="myLine">You &nbsp; / &nbsp; ' + prompt + '</div>' : '') +
      '<p aria-live="polite">“' +
      text +
      '”</p>' +
      (secret?.kind === 'reward' ? souvenir(secret.index, book) : ''),
    [
      ...options.map((choice): [string, () => void] => [choice.prompt, () => talk(choice)]),
      [
        'Radio · ' + radioStation.preview(id),
        () => {
          leaveTalk()
          tuneIn(id)
        },
      ],
      ['Leave  ·  T', leaveTalk],
    ],
  )
  const actions = panel.querySelectorAll('.actions button')
  options.forEach(({ clip, read }, i) => {
    const target = script[clip].actor
    const cue = document.createElement('span')
    cue.textContent = (read ? '↻ ' : '') + cast[target][0] + (target === id ? '' : '  ↗')
    cue.className = 'callSign'
    if (clip.startsWith('ghost-')) {
      actions[i].classList.add('whisper')
      cue.textContent = '✦ ' + cast[target][0]
    }
    actions[i].prepend(cue)
  })
  panel.insertAdjacentHTML(
    'beforeend',
    '<div id="comms"><span id="level" aria-hidden="true"></span><button id="dispatch">Dispatch</button><button id="replay">Replay</button><button id="spoken" title="Toggle spoken dialogue (V)"></button></div>',
  )
  el('dispatch').onclick = () => talk(chat.dispatch)
  const replay = el('replay') as HTMLButtonElement
  const toggle = el('spoken')
  updateVoiceControls = () => {
    replay.disabled = !audible || !spoken
    toggle.setAttribute('aria-pressed', String(spoken))
    toggle.textContent = spoken ? 'Voice on · V' : 'Text only · V'
    if (replay.disabled) replay.textContent = !audible ? 'Muted · M' : 'Replay'
  }
  playDialogue = () => {
    updateVoiceControls()
    city.staff.talk(!radio && spoken && audible ? speaker : -1)
    void voice(key, radio, (state) => {
      replay.textContent = state === 'Playing' ? '↻ Replay' : state
      if (state === 'Replay' || state === 'Retry') city.staff.talk(-1)
    })
  }
  toggle.onclick = () => {
    toggleSpeech()
    playDialogue()
  }
  replay.onclick = playDialogue
  playDialogue()
}
el('talk').onclick = () => talk()
function save() {
  if (film || shift.single) return
  try {
    if (shift.done || shift.index === 0) localStorage.removeItem(saved)
    else
      localStorage.setItem(
        saved,
        JSON.stringify({
          index: shift.index,
          retries,
          pulses,
          relay,
          misses: shift.misses,
          seconds: shift.seconds,
          ...(shift instanceof Recovery
            ? { seed: shift.seed, discarded: shift.discarded }
            : { restored: shift.restored }),
          x: player.x,
          z: player.z,
        }),
      )
  } catch {}
}
function load() {
  try {
    const s = checkpoint(campaign, difficulty)
    if (!s) return
    retries = Number.isSafeInteger(s.retries) && s.retries >= 0 ? s.retries : 0
    relay = [1, 2].includes(s.relay) ? s.relay : 0
    pulses = Number.isInteger(s.pulses) ? s.pulses : 0
    if (advanced) {
      shift = new Recovery(s.index, s.seed, rush, pg19)
      shift.discarded = Number.isSafeInteger(s.discarded) ? s.discarded : 0
    } else {
      shift = new Shift(s.index)
      shift.restored = s.restored
    }
    shift.misses = s.misses
    shift.seconds = s.seconds
    player.x = s.x
    player.z = s.z
    player.floor = city.floor(player.x, player.z)
    const p = city.nav.route(player, shift.targetId, 6, viaLift())[5] ?? shift.target
    player.yaw = Math.atan2(player.x - p.x, player.z - p.z)
    returning = true
  } catch {}
}
function resetInput() {
  keys.clear()
  diveId = riseId = -1
  stayUnder = false
  diveStart = undefined
  steering = false
  guideId = -1
  trip.stop()
  world.classList.remove('dragging', 'aiming')
  turnId = moveId = -1
  mx = my = 0
  stick.style.transform = ''
}
let trafficState: Flow = 'flow'
let stationView: { site: number; flow: Flow; light: number } | undefined
let lastRender = 0
let platform: { start: number; stop?: () => void; label: HTMLElement } | undefined
function showPlatform() {
  platform?.stop?.()
  platform = { start: now, stop: reduced ? undefined : departTrain(), label: el('departureStatus') }
  document.body.dataset.departure = 'true'
}
function inspectStation() {
  if (film || !['terminal', 'notes', 'failed'].includes(mode)) return
  // A handoff already points to the next stop. Keep the view on the
  // station the player actually touched until they choose to walk away.
  const handoff = mode === 'notes'
  const reading = handoff ? undefined : circuit(attempt)
  const flow = reading?.state ?? 'ready'
  const site = handoff ? (stationView?.site ?? shift.targetId) : shift.targetId
  const denied = mode === 'failed' || !!panel.querySelector('.mismatch, .note, .wrong')
  const success = handoff || shift.recovered
  const light = denied && !success ? 0xff623d : signalColor[flow]
  const status = handoff
    ? 'Stop 1 clear'
    : shift.recovered
      ? 'Verified'
      : mode === 'failed'
        ? 'Failed'
        : denied
          ? 'Check'
          : flow
  const message = handoff ? notes[campaign][shift.index][0] : reading!.value
  city.stations[site].signal(status, message, light)
  stationView = { site, flow, light }
  document.body.dataset.inspect = success ? 'verified' : denied ? 'rejected' : flow
  lastRender = 0
}
function setMode(next: string) {
  if (ticket.open) ticket.close()
  if (mux.open) mux.close()
  display?.reset()
  const old = mode
  if (platform) {
    platform.stop?.()
    platform = undefined
    delete document.body.dataset.departure
  }
  if (stationView && !['terminal', 'notes', 'failed'].includes(next)) {
    const station = city.stations[stationView.site]
    if (!station.resolved) station.clearSignal()
    stationView = undefined
    delete document.body.dataset.inspect
    if (city.camera.view?.enabled) city.camera.clearViewOffset()
  }
  if (next !== old) {
    clockStart = undefined
    radioStation.off()
    if (old === 'terminal' || old === 'failed' || old === 'notes') stopVoice()
  }
  mode = document.body.dataset.mode = next
  if (next === 'play' || next === 'film') {
    theme?.end()
    theme = undefined
  } else theme?.update()
  resetInput()
  el('overlay').hidden = ['play', 'loading', 'menu', 'film'].includes(mode)
  el('hud').hidden = mode !== 'play'
  if (mode !== 'play') {
    if (mode !== 'menu' && mode !== 'dialogue') quietCity()
    if (old === 'play') stopVoice()
    city?.path.clear()
    if (document.pointerLockElement) document.exitPointerLock()
  }
  if (mode === 'play') {
    // A shift queued during loading can start without a title-screen click.
    // Attach city audio to the unlocked device before the first dispatch.
    if (!film) wakeAudio()
    if (attempt.run !== shift || attempt.index !== shift.index) {
      attempt = new Attempt(campaign, shift, difficulty)
      firstConsole = undefined
    }
    if (!shift.done) trafficState = circuit(attempt).state
    const clip = linesFor(0, campaign, shift.index, shift.phase, false)[3]
    const announce = gardenStop < 0 && clip !== broadcast
    if (announce) {
      broadcast = clip
      brief = 8
      if (!film) void voice(clip, true)
    }
    const c = shift.current
    if (advanced)
      city.stations[shift.targetId].assign(
        c.name + ' / ' + shift.alarm,
        zero(shift.index + 1) + (shift.phase ? 'B' : 'A'),
      )
    el('mission').textContent = c.name
    el('number').textContent =
      (pg19 ? 'PG19 ' : rush ? 'Rush Hour ' : advanced ? 'Recovery ' : 'Incident ') +
      zero(shift.index + 1) +
      (shift.single ? ' · Single' : ' / ' + zero(total)) +
      ' · ' +
      levelName(difficulty)
    const openingWalk =
      pg19 && !shift.index && !shift.phase && !firstConsole && gardenStop < 0 && attempt.guided
    el('hud').classList.toggle('openingWalk', openingWalk)
    el('go').textContent = 'Reach ' + shift.target.area
    if (gardenStop >= 0) {
      el('mission').textContent = 'Scary Patch Contest'
      el('number').textContent = 'PG19   /   ' + city.garden.register.total + ' of 6 lit'
      el('go').textContent = 'Reach ' + destination().area
    }
    el('yardNav').textContent =
      (mobile ? '' : 'H · ') + (gardenStop >= 0 ? 'Resume mission route' : 'Visit Patch Graveyard')
    if (announce)
      el('brief').innerHTML =
        '<small>Mara &nbsp; // &nbsp; Dispatch &nbsp; · &nbsp; ' +
        (advanced ? shift.alarm : shift.targetId >= 5 ? 'Trace found' : shift.alarm) +
        '</small>' +
        script[clip].text
  }
}
let deskActor = 0
function consult() {
  if (deskOpen() || shift.recovered || shift.done || !['play', 'terminal', 'dialogue'].includes(mode))
    return
  const npc = mode === 'dialogue'
  const evidence = mode === 'terminal' ? consoleEvidence(panel) : ''
  const info = agentBrief(attempt, evidence, npc ? deskActor : undefined)
  if (document.pointerLockElement === world) document.exitPointerLock()
  resetInput()
  clockStart = undefined
  quietCity()
  if (npc) {
    stopVoice()
    updateVoiceControls()
  }
  openDesk(info, npc, () => {
    resetInput()
    clockStart = undefined
    previous = performance.now()
    display?.reset()
  })
}
el('fieldAI').onclick = consult
el('streetDesk').innerHTML = deskTabs('street')
tabs(el('streetDesk'), openTicket)
function openTicket(selected: Topic) {
  if (ticket.open || deskOpen() || !['play', 'terminal'].includes(mode)) return
  const consoleOpen = mode === 'terminal'
  if (!consoleOpen && wide) toggleMap()
  if (document.pointerLockElement === world) document.exitPointerLock()
  resetInput()
  const yard = gardenStop >= 0
  const pool = !yard && inBasin(player)
  const upgrade = pg19 && !shift.index && !shift.phase && shift instanceof Recovery ? shift.study : null
  const first = upgrade && !upgrade.step
  const area = destination().area
  const close = yard ? withinYard(player) === gardenStop : nearby()
  const navigate = pool
    ? 'Swim out'
    : yard
      ? 'Walk to ' + (gardenStop ? 'marker ' + zero(gardenStop) : 'the arch')
      : 'Walk to ' + area
  const inspect = yard
    ? gardenStop
      ? 'Inspect marker'
      : 'Open contest register'
    : first
      ? 'Inspect spares'
      : 'Open terminal'
  const current = yard ? 'Patch Graveyard' : area
  const count = yard
    ? 'Patch Graveyard'
    : routeName + ' · Request ' + zero(shift.index + 1) + ' · Step ' + (shift.phase + 1) + '/2'
  const header = yard ? 'Scary Patch Contest' : shift.current.name
  const budget =
    consoleOpen && difficulty === 'hard'
      ? '<span>Console time left <time>' + countdown(attempt.remaining) + '</time></span>'
      : ''
  const action = consoleOpen ? 'Back to console' : close ? inspect : navigate
  ticket.innerHTML = `<button id="ticketExit" aria-label="Close briefing">×</button>
 <small>${count}</small><h2 id="ticketTitle">${header}</h2>
 ${deskTabs('ticket')}
 <div id="ticketCopy" aria-live="polite"></div>
 <div class="ticketActions"><button id="ticketAction" class="primary">${action}</button>
 ${consoleOpen ? '' : '<button id="ticketBack" class="secondary">Back to street</button>'}
 </div>${budget}`
  const exit = () => ticket.close()
  el('ticketExit').onclick = exit
  if (!consoleOpen) el('ticketBack').onclick = exit
  el('ticketAction').onclick = () => {
    exit()
    if (consoleOpen) return
    if (close) use()
    else trip.route = true
  }
  const note = yard
    ? 'Read the register at the arch, inspect each stone and pick the fate of six proposed changes.'
    : pool
      ? 'Swim across the Buffer Pool to inspect the pages in shared memory.'
      : requestText(campaign, shift.index)
  const step = yard
    ? 'Follow the next marker. Reopen the map to resume your mission.'
    : pool
      ? 'Choose Swim out to return to your request. ' + requestText(campaign, shift.index)
      : first
        ? 'At Backend Row, inspect the three spare servers. You need one with a complete copy of the live database.'
        : upgrade
          ? 'You converted Green on PG18. Prepare its upgrade to PG19 while Blue keeps taking orders.'
          : shift.dispatch
  const tip = yard
    ? 'Read the clue on the marker. Compare the proposal with the change that reached the release.'
    : pool
      ? 'The readout shows the frame below you. The mean waterline tracks the share of occupied frames in the sample.'
      : ticketHint(attempt)
  const road = consoleOpen
    ? 'You’re already at the console. Choose Back to console to continue with your current selections.'
    : pool
      ? 'Swim out follows a ramp back to the street and rejoins the route. ' +
        (mobile ? 'Tap Dive to stay under or ↑ to rise.' : 'Tap C to stay under or Space to rise.')
      : close
        ? 'You’ve arrived. Choose ' +
          inspect +
          (mobile ? ' to begin.' : ' or press E on the street to begin.')
        : 'Choose ' + navigate + ' to follow the gold route. At the destination, choose ' + inspect + '.'
  const help = mobile
    ? 'Move with the stick and swipe to look. Tap the map to see the route.'
    : 'Click the street to walk. Drag to look, or move with WASD. Hold R to follow the route. Tab opens the map.'
  tabs(
    ticket,
    (topic) => {
      el('ticketCopy').innerHTML =
        topic === 'request'
          ? '<strong>' + note + '</strong><p>' + step + '</p>'
          : topic === 'hint'
            ? '<strong>' +
              tip +
              '</strong><p>' +
              (yard || pool
                ? 'You can explore here without losing your mission progress.'
                : attempt.guided
                  ? 'You can retry this request without losing points.'
                  : 'Reading a hint costs no points or chances.') +
              '</p>'
            : '<strong>' + road + '</strong><p>' + help + '</p>'
      if (topic === 'navigate' && !consoleOpen) {
        const route = document.createElement('canvas')
        route.setAttribute('aria-label', 'Gold route from your position toward ' + current)
        const path = city.nav.route(player, destinationId(), 4000, viaLift())
        city.nav.draw(route.getContext('2d')!, player, destinationId(), path, false, advanced)
        el('ticketCopy').prepend(route)
      }
    },
    selected,
  )
  ticket.showModal()
  el('ticket-' + selected).focus({ preventScroll: true })
}

// Rebuilding a station should leave the control under the same finger.
function anchorChoice(button: HTMLButtonElement) {
  const y = button.getBoundingClientRect().top,
    top = panel.scrollTop
  const props = Object.entries(button.dataset)
  const open = Array.from(panel.querySelectorAll('details'), (d) => d.open)
  return () => {
    const current = Array.from(panel.querySelectorAll('button')).find((b) =>
      props.every(([k, v]) => b.dataset[k] === v),
    )
    if (!current) return false
    panel.querySelectorAll('details').forEach((d, i) => {
      if (open[i]) d.open = true
    })
    if (!current.disabled) current.focus({ preventScroll: true })
    panel.scrollTop = top ? panel.scrollTop + current.getBoundingClientRect().top - y : 0
    return true
  }
}
function fitStation() {
  delete panel.dataset.fit
  if (mode !== 'terminal' || shift.recovered) return
  for (const fit of ['compact', 'snug']) {
    if (panel.scrollHeight <= panel.clientHeight + 1) break
    panel.dataset.fit = fit
  }
}
addEventListener('resize', () => {
  if (mode === 'terminal') {
    const pos = panel.scrollTop
    fitStation()
    panel.scrollTop = pos
  }
})
function modal(title: string, label: string, body: string, actions: [string, () => void][]) {
  delete panel.dataset.fit
  panel.innerHTML =
    '<small>' + label + '</small><h2 id="heading">' + title + '</h2>' + body + '<div class="actions"></div>'
  actions.forEach(([name, run], i) => {
    const btn = document.createElement('button')
    btn.className = i ? 'secondary' : 'primary'
    btn.textContent = name
    btn.onclick = run
    panel.lastElementChild!.append(btn)
  })
  if (mode === 'complete') panel.insertAdjacentHTML('beforeend', missionNotes(campaign))
  if (mode === 'terminal' && !shift.recovered && difficulty === 'hard') {
    const clock = document.createElement('div')
    clock.id = 'deadline'
    clock.innerHTML =
      '<strong>Hard</strong> · Console time left <b role="timer">' + countdown(attempt.remaining) + '</b>'
    clock.classList.toggle('urgent', attempt.remaining <= 30)
    panel.prepend(clock)
  }
  if (!film && mode === 'terminal' && attempt.run === shift && !shift.done) instrument(attempt, panel)
  inspectStation()
  panel.scrollTop = 0
  panel.querySelector('button')?.focus({ preventScroll: true })
  if ((mode === 'terminal' && !shift.recovered) || mode === 'dialogue') {
    const button = document.createElement('button')
    button.className = 'deskLink'
    button.setAttribute('aria-haspopup', 'dialog')
    button.setAttribute('aria-keyshortcuts', 'I')
    button.textContent = mode === 'dialogue' ? 'AI desk with ' + cast[deskActor][0] + ' · I' : 'AI desk · I'
    button.onclick = consult
    panel.querySelector(':scope > small')!.before(button)
    if (mode === 'terminal') {
      const view = document.createElement('button')
      view.className = 'deskLink requestLink'
      view.id = 'consoleRequest'
      view.textContent = 'Request'
      view.setAttribute('aria-haspopup', 'dialog')
      view.onclick = () => openTicket('request')
      button.after(view)
      if (!film && attempt.run === shift)
        mountWorkstation(attempt, panel, (kind) => {
          if (mode !== 'terminal' || !(shift instanceof Recovery) || attempt.failed) return
          const before = shift.targetId
          if (!acceptQuery(shift, kind)) return
          chime([392, 523, 784])
          if (shift.phase) firstReport(before === shift.targetId)
          else recoveryTerminal(shift)
        })
    }
  }
  if (reply) {
    crewNote(panel, campaign, shift.index, reply, heard)
    // Keep reading above potentially long outcomes and crew messages on phones.
    if (reply === 'solved') {
      panel
        .querySelector('h2')!
        .after(panel.querySelector('.explainer')!, panel.querySelector('.labResult')!)
    }
    reply = undefined
  } else if (mode === 'terminal' && !shift.recovered && panel.querySelector('.fieldNotes')) {
    if (attempt.gate) crewNote(panel, campaign, shift.index, 'hard', heard)
    else if (!shift.phase && attempt.guided) crewNote(panel, campaign, shift.index, 'easy', heard)
  }
  fitStation()
}
let leg = -1
const departure = { ...player }
const resume = () => {
  if (shift.targetId !== leg) {
    liftChoice = undefined
    leg = shift.targetId
    Object.assign(departure, player)
  }
  setMode('play')
}
function returnToRoute() {
  gardenStop = -1
  climb.reset()
  lift.reset()
  liftChoice = undefined
  swim.reset()
  Object.assign(player, departure, { height: 0, velocity: 0, pitch: 0.035 })
  const next = city.nav.route(player, shift.targetId, 6, viaLift())[5] ?? shift.target
  player.yaw = Math.atan2(player.x - next.x, player.z - next.z)
  city.path.reset()
  if (wide) toggleMap()
  resume()
}
// Only an explicit Mouse look action can capture the pointer.
const lookButton = el('mouseLook')
lookButton.hidden = mobile || typeof world.requestPointerLock !== 'function'
lookButton.onclick = lockMouse
function lockMouse() {
  if (document.pointerLockElement === world) return document.exitPointerLock()
  if (wide) toggleMap()
  if (mode === 'pause') resume()
  if (mode !== 'play') return
  lookButton.blur()
  resetInput()
  const declined = () => {
    if (mode !== 'play') return
    brief = 4
    el('brief').textContent = 'Mouse lock unavailable. Drag to look around.'
  }
  try {
    world.requestPointerLock()?.catch(declined)
  } catch {
    declined()
  }
}
function pause() {
  if (mode !== 'play' && mode !== 'missions') return
  setMode('pause')
  modal(
    'Shift paused',
    'PGSimCity · ' + levelName(difficulty) + ' &nbsp; / &nbsp; ' + timer(),
    '<p>' +
      shift.dispatch +
      '</p><p>' +
      (shift.single ? 'Single incident · ' : shift.count + ' of ' + total + ' incidents resolved · ') +
      shift.score +
      ' points · ' +
      attempt.label +
      '</p><div id="audioLayers" role="group" aria-label="Picture and sound"></div>',
    [
      ['Resume', resume],
      ...(!mobile && typeof world.requestPointerLock === 'function'
        ? [['Resume with mouse lock', lockMouse] as [string, () => void]]
        : []),
      ['Choose mission', () => chooseMission()],
      [
        'Crew radio · ' + radioStation.preview() + '  /  J',
        () => {
          resume()
          tuneIn()
        },
      ],
      ['Back to route', returnToRoute],
      ['Controls', help],
      ['Restart', restart],
    ],
  )
  const layer = (name: string, on: () => boolean, change: () => void) => {
    const button = document.createElement('button')
    function sync() {
      button.textContent = name + ' · ' + (on() ? 'On' : 'Off')
      button.setAttribute('aria-pressed', String(on()))
    }
    button.onclick = () => {
      change()
      sync()
    }
    sync()
    el('audioLayers').append(button)
  }
  layer(
    'Bloom',
    () => city.glow.enabled,
    () => {
      city.glow.enabled = !city.glow.enabled
      try {
        localStorage.setItem('nightShift.bloom', String(city.glow.enabled))
      } catch {}
    },
  )
  layer(
    'Steps',
    () => footstepsOn,
    () => toggleLayer('steps'),
  )
  layer(
    'Ambience',
    () => ambienceOn,
    () => toggleLayer('ambience'),
  )
  layer('Voices', () => spoken, toggleSpeech)
}
function restart() {
  setMode('restart')
  if (shift.single) {
    modal(
      'Restart incident?',
      routeName,
      '<p>Retry this incident with a new score. Your mission checkpoint stays saved.</p>',
      [
        ['Keep playing', resume],
        ['Restart', fresh],
      ],
    )
    return
  }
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
    'Night Shift / ' + routeName,
    `
    <p><strong>Click the gold button to walk to your next stop.</strong> Click again to inspect the console and choose an action. You can also click the gold diamond. Click Stop or use the movement keys to take over.</p>
    <p>Each request is a database incident. Choose <strong>Request</strong> on the street or at the console to read it again. <strong>Navigate</strong> shows the route. <strong>Hint</strong> gives you a clue for the current step. Hints cost no points. On Hard, the console timer keeps running while you read the request or a hint.</p>
    <p>Press <strong>~</strong> in the street or at a station. Try <strong>\\d</strong> in the PostgreSQL 19 WASM lab or <strong>ls</strong> in the virtual shell. Case readings and services are simulated. Ctrl+B then N switches windows. Esc goes back. The Hard timer keeps running at a station.</p>
    <p>In PG19 Study you can write your own answer at the first stop of each incident. Open 0:psql. Run queries with Enter and use Shift+Enter for a new line. Choose Test SQL or press Ctrl+Enter. Apply a passing answer at the desk. You can also solve everything with the desk controls.</p>
    <p>Click a spot on the street to walk a short distance. Drag to look around. On touchscreens use the left stick and swipe on the right. Press X or choose Mouse look for continuous turning. Move with WASD. Esc releases the cursor.</p>
    ${pg19 ? '<p>Start on PostgreSQL 18 with a spare physical standby. Use pg_createsubscriber on the matching PG18 standby, upgrade the subscriber, then learn what changes on 19 across five incidents. Workloads, budgets and clocks are simulated.</p>' : advanced ? '<p>Work through three independent incidents. Inspect each instrument and take the evidence to the next console. Each route saves separately.</p>' : ''}
    <p>Choose mission on the title screen or press P during play. Choose one of four missions or practice a single incident for a separate score out of 200. Single incidents leave your mission checkpoint intact.</p>
    <p>Press T near a crew member. Ask follow-up questions or reach a second voice by radio (↗). Each person has a story and remembers your reply this run. Dispatch replays the current assignment.</p>
    <p>Press I or choose AI desk on the street, at a console or in conversation. Read the crew’s recorded exchange, check a draft or ask an agent your own question. In a conversation, the speaker can ask too. The clock pauses. Live replies can be wrong and never operate the console.</p>
    <p>Each stop unlocks a Read explainer card with sources. Use E to continue from the first stop. Reading pauses the deadline. Reopen notes under Choose mission or on your final report.</p>
    <p>Follow the gold route. Check the street name under the map. Tap the map or press Tab for the street plan. The gold line leads to your console. Hold R to follow the route. Press Space or tap ↑ as a blue gate turns green for a speed boost. Use each console within three metres.</p>
    <p>Press H or open the map and choose Visit Patch Graveyard. Follow the gold route and use E at the arch. Solve six mysteries from the PG19 Scary Patch Contest. Ask the crew personal questions and watch for ✦. Press H again to resume your mission route.</p>
    <p>Swim in the Buffer Pool. Cross the North Causeway from Query Lane and walk down the blue ramp. Tap C to stay underwater or hold it for a short dive. Space brings you up. On touchscreens tap Dive or ↑. Hold R or tap Swim out to rejoin the route. Follow the dive log arrow underwater to find free frames, clean pages and dirty pages. Water level follows occupancy in the simulated sample.</p>
    <p>Storage is 52 m below Query Lane. Walk down the seven flights at the east end or press C at the service lift farther west. For a trip between levels, L switches the gold route between stairs and lift. Hold R to follow it, including boarding the lift.</p>
    <dl><dt>W A S D / ↑ ↓</dt><dd>Move</dd><dt>Drag / ← →</dt><dd>Look around</dd><dt>Shift / Space</dt><dd>Run / Jump</dd><dt>T</dt><dd>Talk to crew · V toggles spoken lines</dd><dt>J</dt><dd>Start or stop a crew radio story. Also available from pause.</dd><dt>C</dt><dd>Climb or descend at either gold ladder on the Backend Row sign. R returns to street level.</dd><dt>E</dt><dd>Use terminal · click or Tab and Enter</dd><dt>G / FPS</dt><dd>Auto, Fast or Ultra graphics</dd><dt>P / M / F</dt><dd>Pause / Sound / Fullscreen</dd></dl>
    ${pg19 ? '<p>After upgrading the subscriber, press B or tap Live catch-up to try three surges en route to Standby B. Hit B as the line enters each orange zone. You have one 80-second I/O reserve per wave, at 25× speed. Keep backlog growth within 9 GiB of its lowest point. You can always run a steady test at the console.</p><p>On the second incident, press B after repairing the pager. Press B when a buffer content lock appears. Let cleanup and mapping pass. Tag all three modes to unlock a clue from the lab.</p>' : ''}
    <p>Press Q or tap Traffic to label nearby flights. Blue pods carry sampled SQL requests, green pods bring results back and red pods hover at blocked backends. The flight time is illustrative. Underground, Q shows readings from PGSimCity’s model. The small fleet above the active console follows the mission. Watch it slow, queue or clear as you change the plan. Open City traffic in the console to see the numbers.</p>
    <p>Easy allows unlimited tries without penalty. Medium gives you a guided PG19 opening and limited chances afterward. Hard adds live decisions and a shared countdown across both consoles. The timer stops when you leave the terminal. ◆ marks a decision. A rejected decision costs one chance and 25 points. Both consoles share the incident budget. Hints, previews and optional street exercises are free. The rooftop relay protects one decision.</p>
    <p>At zero chances the incident ends. Retry from its first console with the same evidence and your earlier score. Each incident earns up to 200 points. Mission progress saves when you advance to the next incident.</p>
    <div class="meta">PGSimCity · ${pg19 ? 'PostgreSQL 19 study' : 'PostgreSQL 18 model'} · Local SQL lab in WebAssembly</div>`,
    [['Got it', back]],
  )
}
function fresh() {
  startRun(campaign, shift.single ? shift.index : undefined, false)
}
function startRun(
  key: Campaign,
  mission?: number,
  restore = true,
  level: Difficulty = difficulty,
  atPool = false,
  atGate = false,
) {
  gardenStop = -1
  difficulty = level
  ;({ campaign, pg19, rush, advanced, saved, total, routeName } = campaignSettings(key))
  document.title = routeName + ' • PGSimCity Night Shift'
  for (const station of city.stations) station.assign('', '')
  met.clear()
  resetDesk()
  heard.clear()
  broadcast = ''
  lastNearby = -1
  climb.reset()
  lift.reset()
  liftChoice = undefined
  relay = 0
  shift = makeRun(key, mission)
  if (wide) toggleMap()
  mapDirty = true
  routeId = -1
  leg = -1
  city.path.reset()
  pulses = 0
  retries = 0
  returning = false
  swim.reset()
  Object.assign(player, { ...spawn, floor: 0, height: 0, velocity: 0, stride: 0 })
  player.floor = city.floor(player.x, player.z)
  diveLog = new DiveLog()
  if (atPool) Object.assign(player, poolStart)
  if (!shift.single) {
    if (restore) load()
    else save()
  }
  if (atGate) {
    gardenStop = 0
    Object.assign(player, { x: stops[0].x, z: stops[0].z, floor: 0, yaw: 0, pitch: 0.18 })
  }
  // Links retain the mission and difficulty, while the root always opens PG19.
  const url = new URL(location.href)
  for (const id of [...Object.keys(campaigns), 'missions', 'mission', 'trailer', 'lab'])
    url.searchParams.delete(id)
  if (!atPool) url.searchParams.delete('pool')
  if (!atGate) url.searchParams.delete('graveyard')
  if (!sqlEntry()) url.searchParams.delete('sql')
  // A refresh of an active shift is a direct campaign visit, even on PG19.
  url.searchParams.set(key, '')
  if (mission !== undefined) url.searchParams.set('mission', String(mission + 1))
  if (level !== 'medium') url.searchParams.set('difficulty', level)
  else url.searchParams.delete('difficulty')
  history.replaceState(null, '', url)
  resume()
}

let queued: { key: Campaign; level: Difficulty; index?: number } | undefined
export function earlyBoard(dialog: HTMLDialogElement) {
  missionBoard(
    dialog,
    queued?.key ?? campaign,
    undefined,
    queued?.level ?? difficulty,
    (key, level, index) => {
      queued = { key, level, index }
      el('earlyPick').textContent =
        (index === undefined ? campaigns[key].title : campaigns[key].list[index].name) +
        ' · ' +
        levelName(level) +
        ' ✓'
      dialog.close()
    },
    () => dialog.close(),
  )
}
function chooseMission(openAt: Campaign = campaign) {
  const origin = mode
  const paused = origin === 'pause'
  const live = paused && !shift.single ? campaign : undefined
  function back() {
    if (paused) pause()
    else if (origin === 'failed') endAttempt(failure)
    else if (origin === 'complete') finish()
    else if (origin === 'terminal') terminal()
    else {
      setMode('menu')
      el('choose').focus({ preventScroll: true })
    }
  }
  function show(selected: Campaign) {
    setMode('missions')
    missionBoard(
      panel,
      selected,
      live,
      difficulty,
      (key, level, index) => {
        if (key === live && level === difficulty && index === undefined) {
          resume()
          return
        }
        const launch = () => startRun(key, index, true, level)
        if (!paused) {
          launch()
          return
        }
        setMode('switch')
        modal(
          'Leave this run?',
          routeName,
          '<p>Unfinished work on this incident will be lost. Mission checkpoints stay saved.</p>',
          [
            ['Keep playing', resume],
            ['Switch mission', launch],
            ['Back', () => show(key)],
          ],
        )
      },
      back,
    )
  }
  show(openAt)
}
function tally(n: number, singular: string, plural = singular + 's') {
  return n + ' ' + (n === 1 ? singular : plural)
}
function runTotals() {
  return [
    tally(shift.misses, 'penalty', 'penalties'),
    tally(retries, 'retry', 'retries'),
    tally(pulses, 'boost'),
  ].join(' · ')
}
function singleReport(result: string) {
  modal(
    'Incident complete',
    routeName + ' &nbsp; / &nbsp; ' + shift.current.name,
    '<h3>' +
      shift.score +
      ' / 200 points</h3><p>' +
      shift.outcome +
      '</p>' +
      result +
      '<div class="meta">Single incident · ' +
      timer() +
      ' · ' +
      tally(retries, 'retry', 'retries') +
      ' · Mission unchanged</div>',
    [
      ['Choose mission', () => chooseMission()],
      ['Replay', fresh],
      [checkpoint(campaign, difficulty) ? 'Resume mission' : 'Start mission', () => startRun(campaign)],
    ],
  )
}
function finish() {
  setMode('complete')
  if (shift instanceof Recovery && pg19) {
    modal(
      'City on 19',
      'PostgreSQL 19 &nbsp; / &nbsp; ' + timer(),
      '<p>The first morning train has left. Green is serving the city, the pager tracks all three buffer content lock modes, and the passenger audit is clean.</p><h3>' +
        shift.score +
        ' / 1000 points</h3><pre>' +
        chapters.map((c) => '✓ ' + c.name + '   ·   ' + c.alarm).join('\n') +
        '</pre><p>' +
        runTotals() +
        '</p>',
      [
        ['Choose mission', () => chooseMission()],
        ['New run', fresh],
        ['Title screen', () => location.reload()],
      ],
    )
    return
  }
  if (shift instanceof Recovery) {
    modal(
      rush ? 'Cutover complete' : 'Recovery complete',
      (rush ? 'Rush Hour' : 'Recovery Lab') + ' &nbsp; / &nbsp; ' + timer(),
      rush
        ? `<p>Five contention waves cleared. Cleanup complete. The simulated 50 TiB upgrade reached PostgreSQL 18 with zero rejected requests.</p><h3>${shift.score} / 600 points</h3><pre>${shift.ops.pending} writes queued · ${shift.ops.fenceLabel} write fence
${runTotals()}</pre>`
        : `<p>All three drills passed. The evidence is sealed and both salvage clones are offline.</p>
    <h3>${shift.score} / 600 points</h3>
    <pre>✓ Backup    Corrupt copy isolated
✓ WAL       4 receipts reconciled
✓ Heap      6 unique bookings</pre>
    <p>${runTotals()} · ${tally(shift.discarded, 'discarded clone')}</p>`,
      [
        ['Choose mission', () => chooseMission()],
        ['New evidence', fresh],
        ['Title screen', () => location.reload()],
      ],
    )
    return
  }
  const results = shift.restored
  modal(
    'City online',
    'Shift complete &nbsp; / &nbsp; ' + timer(),
    `<p>All five model checks passed. The last train is on the board.</p>
  <h3>${shift.score} / 1000 points</h3><p>${runTotals()}</p>
  <pre>${cases.map((c, i) => '✓ ' + c.area.padEnd(18) + results[i]).join('\n')}</pre>`,
    [
      ['Choose mission', () => chooseMission()],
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
function firstReport(sameConsole: boolean) {
  setMode('notes')
  const [headline] = notes[campaign][shift.index]
  unlock(campaign, shift.index, true)
  const express = campaign === 'pg19' && shift.index === 2 && !film
  const next = sameConsole ? () => terminal() : resume
  const label = sameConsole ? 'Continue here' : 'Head to ' + shift.target.area
  modal(
    headline,
    shift.current.name + ' &nbsp; / &nbsp; Stop 1 of 2 · +75 points',
    (shift instanceof Recovery && shift.pg19 && shift.index === 0
      ? '<p>Blue is still taking orders. Green has <strong>' +
        shift.study.lag +
        ' GiB</strong> of changes to apply. Catch it up before switching writers.</p>'
      : '') +
      (express
        ? '<div class="departure"><div><b>03</b><span>Night Express<small id="departureStatus">Gates opening</small></span></div><span>10,000 tickets<br>1 held at gate</span></div>'
        : '') +
      firstNote(campaign, shift.index) +
      '<div class="meta">Saved to Choose mission' +
      (difficulty === 'hard' ? ' · Clock paused' : '') +
      '</div>',
    [
      [label + (mobile ? '' : '  ·  E'), next],
      ...(express && !reduced ? [['Replay departure', showPlatform] as [string, () => void]] : []),
    ],
  )
  if (express) showPlatform()
  if (!film) handoffRadio()
}
// Each colleague has a recorded perspective on the next stop. A player can
// compare reports without losing the result or interrupting the first read.
function handoffRadio() {
  const radio = document.createElement('details')
  radio.className = 'handoffRadio'
  radio.innerHTML = '<summary>Ask the next shift</summary><div></div><p aria-live="polite"></p>'
  const line = radio.querySelector('p')!,
    options = radio.querySelector('div')!
  const lead = script[linesFor(0, campaign, shift.index, 1, false)[1]].actor
  const contacts = [lead, (lead + 3) % cast.length, (lead + 5) % cast.length]
  for (const actor of contacts) {
    const b = document.createElement('button')
    const turn = conversation(actor, campaign, shift.index, 1, met.has(actor), heard).report
    const clip = script[turn.clip]
    const [name, job] = cast[actor]
    b.type = 'button'
    b.title = job
    b.textContent = (turn.read ? '↻ ' : '') + name
    b.onclick = () => {
      for (const btn of options.querySelectorAll('button'))
        btn.setAttribute('aria-pressed', String(btn === b))
      heard.add(turn.clip)
      b.textContent = '↻ ' + name
      line.textContent = name + '  /  ' + job + '   “' + clip.text + '”'
      stopVoice()
      if (spoken && audible) void voice(turn.clip, true)
    }
    options.append(b)
    radio.querySelector('summary')!.textContent = turn.prompt
  }
  radio.ontoggle = () => {
    if (!radio.open && radio.isConnected) stopVoice()
  }
  panel.querySelector('.explainer')!.after(radio)
}
function debrief() {
  reply = 'solved'
  unlock(campaign, shift.index)
  return (
    (attempt.pressure
      ? '<p class="hardResult"><strong>Hard · ' +
        countdown(attempt.remaining) +
        ' left</strong> ' +
        attempt.pressure.result +
        '</p>'
      : '') +
    explainer(campaign, shift.index, false, !!attempt.pressure) +
    labResult(campaign, shift.index)
  )
}

function recoveryTerminal(r: Recovery) {
  if (r.recovered) {
    if (r.single) return singleReport(debrief())
    modal(
      'Drill passed',
      r.alarm + ' &nbsp; / &nbsp; +125 points',
      '<p>' +
        r.outcome +
        '</p>' +
        debrief() +
        '<div class="meta">' +
        routeName +
        ' · ' +
        r.score +
        ' points</div>',
      [
        [
          r.index === total - 1 ? 'File report' : 'Next incident',
          () => {
            r.advance()
            save()
            if (r.done) finish()
            else resume()
          },
        ],
      ],
    )
    return
  }
  modal(
    r.current.name,
    zero(r.index + 1) + ' &nbsp; / &nbsp; ' + r.target.area + ' &nbsp; / &nbsp; ' + r.alarm,
    guide(attempt, relay === 1) + recoveryView(r, attempt.guided),
    [
      [
        toStorage() ? 'Back to storage' : 'Back to street',
        () => {
          resume()
          brief = 0
        },
      ],
    ],
  )
  panel.querySelectorAll<HTMLButtonElement>('[data-op]').forEach((btn) => {
    if (graded(attempt, btn.dataset.op!)) btn.classList.add('decision')
    btn.onclick = () => {
      const restore = anchorChoice(btn)
      const step = r.study.step
      const before = r.targetId
      const phase = r.phase
      const misses = r.misses
      const ok = r.act(btn.dataset.op!, Number(btn.dataset.n))
      r.shielded = saveAttempt(misses)
      chime(!ok ? [196, 147] : r.recovered ? [330, 495, 660, 990] : [392, 523])
      if (attempt.failed) return endAttempt(r.error)
      if (phase !== r.phase) return firstReport(before === r.targetId)
      else {
        recoveryTerminal(r)
        if (!r.error && step === r.study.step && restore()) return
        if (!r.error && r.pg19 && !r.index && !r.phase && !r.study.step && r.study.matchedSpare) {
          const freeze = !(r.study.flags & 1)
          const next = panel.querySelector<HTMLButtonElement>(
            freeze ? '[data-op="toggle"]' : '[data-op="preflight"],[data-op="convert"]',
          )
          next?.focus({ preventScroll: true })
          const show = freeze ? next : panel.querySelector('[data-op="convert"]')
          show?.scrollIntoView({ block: 'nearest' })
        } else if (!r.error)
          panel
            .querySelector<HTMLButtonElement>(
              '[data-op="' + btn.dataset.op + '"][data-n="' + btn.dataset.n + '"]:enabled',
            )
            ?.focus({ preventScroll: true })
      }
    }
  })
  if (r.error) panel.querySelector('.note')?.scrollIntoView({ block: 'nearest' })
}
function pressureTerminal() {
  const gate = attempt.gate!
  modal(
    shift.current.name,
    shift.target.area + ' / Escalation',
    guide(attempt, relay === 1) +
      gate.view() +
      (gate.error ? '<p class="note" role="alert">' + gate.error + '</p>' : ''),
    [[toStorage() ? 'Back to storage' : 'Back to street', resume]],
  )
  panel.querySelectorAll<HTMLButtonElement>('[data-preview]').forEach(
    (b) =>
      (b.onclick = () => {
        const restore = anchorChoice(b)
        gate.select(Number(b.dataset.preview))
        pressureTerminal()
        if (restore()) return
        panel
          .querySelector<HTMLButtonElement>('[data-preview][aria-pressed=true]')
          ?.focus({ preventScroll: true })
        el('commitPlan').scrollIntoView({ block: 'nearest' })
      }),
  )
  el('commitPlan').onclick = () => {
    const status = gate.commit()
    if (status === 'skip') return
    if (status === 'fail') {
      const before = shift.misses++
      const shield = saveAttempt(before)
      chime([196, 147])
      if (attempt.failed) return endAttempt(gate.error)
      gate.error = (shield ? 'Relay used · ' : '−25 · ') + gate.error
      pressureTerminal()
      panel.querySelector('.note')?.scrollIntoView({ block: 'nearest' })
      return
    }
    chime([392, 523])
    if (gate.done && shift instanceof Recovery && shift.pg19 && shift.index === 4)
      shift.study.finishExtensionSwap()
    terminal()
  }
}
function terminal(reason = '', wrong = -1, protectedAttempt = false) {
  if (attempt.failed) return endAttempt(reason)
  if (!shift.phase && !firstConsole) firstConsole = { ...player }
  setMode('terminal')
  if (attempt.gate) return pressureTerminal()
  if (shift instanceof Recovery) return recoveryTerminal(shift)
  const c = shift.current
  if (shift.recovered) {
    if (shift.single)
      return singleReport(
        '<pre>' + shift.alarm + ' → ' + shift.restored[shift.index] + '</pre>' + debrief(),
      )
    modal(
      'Service restored',
      shift.target.area + ' &nbsp; / &nbsp; +125 points',
      '<pre>' +
        shift.alarm +
        '   →   ' +
        shift.restored[shift.index] +
        '</pre><p>' +
        shift.outcome +
        '</p>' +
        debrief() +
        '<div class="meta">Simulated result · ' +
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
  const currentShift = shift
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
              (mb === currentShift.lab?.mb ? 'tested' : '') +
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
    ${guide(attempt, relay === 1)}<pre>${step.evidence}</pre><p>${sample ? 'The first reading is in. Take a second sample to see which values moved.' : step.prompt}</p>
    ${controls}
    ${sample ? '' : step.options.map(([name], i) => '<button class="option decision ' + (i === wrong ? 'rejected' : '') + '"><kbd>' + (i + 1) + '</kbd><span>' + (lab ? name.replace('4MB', (currentShift.lab?.mb ?? 1) + 'MB') : name) + '</span></button>').join('')}
    ${reason ? '<p class="note" role="alert">' + (protectedAttempt ? 'Relay used · ' : attempt.guided ? 'Try again · ' : '−25 · ') + reason + '</p>' : ''}
    <div class="meta">PGSimCity model · ${shift.score} pts · ${shift.phase ? 'Diagnosis +75' : 'Select an action'}</div>`,
    [
      [
        toStorage() ? 'Back to storage' : 'Back to street',
        () => {
          resume()
          brief = 0
        },
      ],
    ],
  )
  if (sample) {
    el('observe').onclick = () => {
      currentShift.observe()
      chime([390, 520])
      terminal()
    }
    return
  }
  panel.querySelectorAll<HTMLButtonElement>('[data-budget]').forEach((btn) => {
    btn.onclick = () => {
      const restore = anchorChoice(btn)
      currentShift.benchmark(Number(btn.dataset.budget))
      chime(currentShift.lab?.files ? [248, 190] : [390, 510])
      terminal()
      restore()
    }
  })
  panel.querySelectorAll<HTMLButtonElement>('.option').forEach((btn, i) => {
    btn.onclick = () => choose(i)
  })
  if (reason) panel.querySelector('.note')?.scrollIntoView({ block: 'nearest' })
}
function choose(i: number) {
  if (mode !== 'terminal' || shift.recovered || shift instanceof Recovery) return
  if (attempt.gate || shift.needSample) return
  if (shift.inLab && i === 0 && !shift.lab) {
    el('result').textContent = 'Choose a budget above to run a 12-second test first.'
    return
  }
  const oldTarget = shift.targetId
  const reason = (i === 0 && shift.labIssue) || shift.step.options[i]?.[1]
  const misses = shift.misses
  if (shift.respond(i)) {
    chime(shift.recovered ? [330, 495, 660, 990] : [392, 523])
    if (!shift.recovered) return firstReport(shift.targetId === oldTarget)
    terminal()
  } else if (!reason) {
    terminal('The recovery check did not pass. The model has reset this incident.')
  } else if (reason) {
    chime([196, 147])
    terminal(reason, i, saveAttempt(misses))
  }
}
function nearby() {
  return (
    Math.hypot(player.x - shift.target.x, player.z - shift.target.z) <= 3 &&
    Math.abs(player.floor - city.stations[shift.targetId].group.position.y) < 1.4
  )
}
function trackGarden(stop: number) {
  if (wide) toggleMap()
  gardenStop = stop
  routeId = -1
  brief = 0
  city.path.reset()
  radioStation.off()
  stopVoice()
  resume()
}
function toggleGarden() {
  if (mode === 'play') trackGarden(gardenStop >= 0 ? -1 : 0)
}
el('yardNav').onclick = toggleGarden
function use() {
  if (mode !== 'play' || wide) return
  const marker = withinYard(player)
  if (marker >= 0) {
    chime([294, 440])
    setMode('yard')
    readMarker(marker, city.garden.register, modal, trackGarden, resume, chime)
    return
  }
  if (nearby() && gardenStop < 0) {
    chime([493, 621])
    terminal()
  }
}
function jump() {
  if (swim.wet || lift.moving || climb.moving || climb.onDeck) return
  if (mode === 'play' && city.path.fire(shift.seconds)) {
    pulses++
    chime([440, 660, 880])
    return
  }
  if (mode === 'play' && player.height === 0) player.velocity = 6.3
}

// A reload or audio interruption can suspend the context even after the
// first gesture. Keep listening so the next deliberate input can resume it.
function unlockSound(e: Event) {
  if (mode === 'loading') return
  // Enabling the title audio collapses its caption. Let the adjacent FPS
  // control receive its click before that changes its position.
  if (e.type !== 'click' && e.type !== 'keydown' && (e.target as Element)?.closest?.('#fps')) return
  if ((e.target as Element)?.closest?.('#sound') || (e as KeyboardEvent).code === 'KeyM') return
  if (!e.isTrusted || (e.type === 'pointerdown' && (e as PointerEvent).pointerType !== 'mouse')) return
  if (e.type === 'keydown' && (e as KeyboardEvent).repeat) return
  wakeAudio()
}
for (const ev of ['pointerdown', 'pointerup', 'keydown', 'click']) addEventListener(ev, unlockSound, true)
function leaveTrailer() {
  panel.querySelector('video')?.pause()
  panel.replaceChildren()
  trailerAudio(false)
  setMode(city ? 'menu' : 'loading')
}
function showLab(route: Campaign) {
  setMode('lab')
  const keys = Object.keys(campaigns) as Campaign[]
  modal(
    'PostgreSQL lab',
    'Field evidence · 16 incidents',
    `<p>We ran these small tests on real PostgreSQL clusters. The city simulates the larger workloads. For hands-on SQL, open the 0:psql window in a mission. It runs PostgreSQL 19 in your browser.</p>
      <div class="labTabs" role="group" aria-label="Mission results">
        ${keys.map((key) => `<button aria-pressed="${key === route}" data-lab="${key}">${campaigns[key].title}</button>`).join('')}
      </div>
      ${campaigns[route].list.map((incident, i) => labResult(route, i, zero(i + 1) + ' · ' + incident.name)).join('')}`,
    [
      [
        'Back to title',
        () => {
          const url = new URL(location.href)
          if (url.searchParams.has('lab')) {
            url.searchParams.delete('lab')
            url.searchParams.set('play', '')
            history.replaceState(null, '', url)
          }
          setMode('menu')
          el('lab').focus({ preventScroll: true })
        },
      ],
    ],
  )
  const close = document.createElement('button')
  close.className = 'labExit'
  close.setAttribute('aria-label', 'Back to title')
  close.textContent = '×'
  close.onclick = () => panel.querySelector<HTMLButtonElement>('.primary')!.click()
  panel.prepend(close)
  panel.querySelectorAll<HTMLButtonElement>('[data-lab]').forEach((button) => {
    button.onclick = () => showLab(button.dataset.lab as Campaign)
    if (button.dataset.lab === route) button.focus({ preventScroll: true })
  })
}
el('lab').onclick = () => showLab(campaign)
el('watch').onclick = () => {
  setMode('trailer')
  modal(
    'Official trailer',
    'Night Shift',
    `<div class="screening">
      <video controls playsinline poster="./trailer.jpg?v=descent" preload="metadata" aria-label="Night Shift trailer"></video>
      <div role="status" class="screeningStatus">Loading trailer</div>
    </div>`,
    [['Back', leaveTrailer]],
  )
  const clip = panel.querySelector('video')!
  const status = panel.querySelector<HTMLElement>('.screeningStatus')!
  clip.onplaying =
    clip.onended =
    clip.onpause =
      () => {
        if (!clip.error) status.hidden = true
      }
  clip.onwaiting = () => {
    if (clip.paused) return
    status.textContent = clip.currentTime ? 'Buffering trailer' : 'Loading trailer'
    status.hidden = false
  }
  clip.onerror = () => {
    status.hidden = false
    status.classList.add('offline')
    status.textContent = 'Trailer unavailable · Reopen to retry'
  }
  clip.src = import.meta.env.DEV
    ? 'https://nikolays.github.io/PGSimCity-NightShift/night-shift.mp4?v=workload'
    : './night-shift.mp4?v=workload'
  clip.muted = !audible
  clip.volume = 1
  trailerAudio(true)
  clip.play().catch(() => {
    clip.controls = true
    if (!clip.error) status.hidden = true
  })
}
function sound() {
  radioStation.off()
  const clip = panel.querySelector('video')
  switchAudio(clip ? !clip.muted : undefined)
  theme?.update()
  paintSpeaker(el('sound'))
  const note = panel.querySelector<HTMLButtonElement>('.crewNote button')
  if (note) note.disabled = !audible || !spoken
  if (mode === 'dialogue') {
    if (audible) playDialogue()
    else {
      city.staff.talk(-1)
      updateVoiceControls()
    }
  }
  if (clip) {
    clip.muted = !audible
    trailerAudio(true)
  }
}
function full() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => {})
}
if (!document.fullscreenEnabled) el('full').hidden = true
el('start').onclick = () => {
  if (visitGarden) startRun(campaign, shift.single ? shift.index : undefined, true, difficulty, false, true)
  else if (visitPool && shift.single) startRun(campaign, shift.index, false, difficulty, true)
  else if (sqlEntry()) {
    // A shared SQL exercise starts on the last walkable tile of the real
    // approach. Leaving via Esc returns to the same kiosk on foot.
    fresh()
    const approach = toStorage() ? { ...lowerDock, floor: bottom } : player
    const last = city.nav.route(approach, shift.targetId, 4000, viaLift()).at(-1)
    if (!last) return
    const { x, z } = last
    const floor = last.y ?? city.floor(x, z)
    if (
      Math.abs(floor - city.stations[shift.targetId].group.position.y) > 1.39 ||
      Math.hypot(x - shift.target.x, z - shift.target.z) > 3
    )
      return
    Object.assign(player, { x, z, floor, yaw: Math.atan2(x - shift.target.x, z - shift.target.z) })
    Object.assign(departure, player)
    brief = 0
    mapDirty = true
    stopVoice()
    terminal()
    el('openPsql').click()
    draw()
  } else if (returning) startRun(campaign)
  else fresh()
}
el('choose').onclick = () => chooseMission()
el('fresh').onclick = fresh
el('help').onclick = help
el('sound').onclick = sound
el('full').onclick = full
el('pause').onclick = pause
el('use').onclick = use
let diveId = -1,
  riseId = -1
let stayUnder = false,
  diveStart: number | undefined
function duckDown() {
  trip.stop()
  steering = false
  diveStart = performance.now()
}
function diveRelease(cancelled = false) {
  if (!cancelled && diveStart !== undefined && swim.wet)
    stayUnder = performance.now() - diveStart < 300 && !stayUnder
  else stayUnder = false
  diveStart = undefined
}
el('jump').onpointerdown = (e) => {
  diveRelease(true)
  riseId = e.pointerId
  el('jump').setPointerCapture(riseId)
  jump()
}
el('dive').onpointerdown = (e) => {
  e.preventDefault()
  duckDown()
  diveId = e.pointerId
  el('dive').setPointerCapture(diveId)
}
const doClimb = () => {
  if (mode === 'play' && (lift.start(player) || climb.start(player))) {
    chime([440, 620])
    city.path.clear()
  }
}
el('climb').onclick = doClimb

addEventListener('keydown', (e) => {
  if (ticket.open) {
    if (e.code === 'Escape') {
      e.preventDefault()
      ticket.close()
    }
    return
  }
  const consoleKey = e.code === 'Backquote' || e.key === '~' || e.key === '\x60'
  if (
    !deskOpen() &&
    (mode === 'terminal' || mode === 'play') &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.metaKey &&
    consoleKey &&
    (!mux.open || !(e.target instanceof HTMLTextAreaElement) || !e.target.value)
  ) {
    e.preventDefault()
    if (e.repeat) return
    if (mux.open) return mux.close()
    if (mode === 'play') {
      if (wide) toggleMap()
      if (document.pointerLockElement) document.exitPointerLock()
      resetInput()
      openStreetLab(attempt)
    } else panel.querySelector<HTMLButtonElement>('#openPsql')?.click()
    return
  }
  if ((mux.open || (mode === 'terminal' && !deskOpen() && panel.querySelector('#muxPeek'))) && muxKey(e))
    return
  if (mode === 'loading' || deskOpen() || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code === 'KeyI' && !e.repeat) {
    consult()
    return
  }
  if (mode === 'play' && (e.code === 'Tab' || (wide && e.code === 'Escape'))) {
    e.preventDefault()
    if (!e.repeat) toggleMap()
    return
  }
  if (e.code === 'Tab' && !el('overlay').hidden) {
    const buttons = [
      ...panel.querySelectorAll<HTMLElement>('summary, button:enabled, a[href], video'),
    ].filter((b) => b.getClientRects().length)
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
  if (
    mode === 'play' &&
    [
      'KeyR',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Escape',
    ].includes(e.code)
  )
    trip.stop()
  if (mode === 'play' && e.code === 'KeyX' && !lookButton.hidden) return lockMouse()
  if (mode === 'play' && e.code === 'KeyH') return toggleGarden()
  if (mode === 'yard' && ['KeyP', 'Escape'].includes(e.code)) return resume()
  if (mode === 'play' && e.code === 'KeyB') reserve()
  if (mode === 'play' && e.code === 'KeyJ') return tuneIn()
  if (mode === 'play' && e.code === 'KeyV') {
    radioStation.off()
    toggleSpeech()
    brief = 2.5
    el('brief').textContent = spoken ? 'Crew voices on' : 'Text only · Press V to hear voices'
    return
  }
  if (e.code === 'KeyV' && mode === 'dialogue') {
    el('spoken').click()
    return
  }
  if (e.code === 'KeyM') sound()
  if (e.code === 'KeyF') full()
  if (e.code === 'KeyG' && (mode === 'menu' || mode === 'play')) el('fps').click()
  if (mode === 'dialogue' && ['KeyT', 'Escape', 'KeyP'].includes(e.code)) {
    leaveTalk()
    return
  }
  if (mode === 'streetNotes' && ['Escape', 'KeyE', 'KeyP', 'KeyB'].includes(e.code)) return resume()
  if (mode === 'notes' && e.code === 'KeyE') {
    panel.querySelector<HTMLButtonElement>('.primary')!.click()
    return
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    const open = panel.querySelector<HTMLDetailsElement>('.explainer[open], .handoffRadio[open]')
    if (open && ['missions', 'terminal', 'notes', 'complete'].includes(mode)) {
      open.open = false
      open.querySelector('summary')?.focus()
      return
    }
    if (mode === 'lab') {
      const lab = panel.querySelector<HTMLDetailsElement>('.labResult[open]')
      if (lab) {
        lab.open = false
        lab.querySelector('summary')?.focus()
      } else panel.querySelector<HTMLButtonElement>('.primary')?.click()
      return
    }
    if (mode === 'missions') {
      el('closeBoard').click()
      return
    }
    if (mode === 'notes') {
      panel.querySelector<HTMLButtonElement>('.primary')!.click()
      return
    }
    if (mode === 'failed') return
    if (mode === 'switch') {
      panel.querySelector<HTMLButtonElement>('button:last-child')?.click()
      return
    }
    if (mode === 'trailer') {
      leaveTrailer()
      return
    }
    if (mode === 'play' && document.pointerLockElement && e.code === 'Escape') document.exitPointerLock()
    else if (mode === 'play') pause()
    else if (mode === 'terminal' && shift.recovered)
      panel.querySelector<HTMLButtonElement>('.actions .primary')?.click()
    else if (mode === 'pause' || mode === 'restart' || (mode === 'terminal' && !shift.recovered)) resume()
    else if (mode === 'help') panel.querySelector('button')?.click()
  } else if (mode === 'play') {
    if (e.code === 'KeyT') talk()
    if (e.code === 'KeyC') {
      if (inBasin(player)) duckDown()
      else doClimb()
    }
    if (e.code === 'KeyL') switchAccess()
    if (e.code === 'KeyQ') scope.click()
    if (e.code === 'KeyE') use()
    if (e.code === 'Space') {
      diveRelease(true)
      jump()
    }
  } else if (mode === 'terminal' && !attempt.gate && shift.needSample && e.code === 'KeyE') {
    el('observe').click()
  } else if (mode === 'terminal' && /^Digit[123]$/.test(e.code)) {
    const index = +e.code.slice(-1) - 1
    const spare = panel.querySelector<HTMLButtonElement>(
      '.labGrid [data-op="select"][data-n="' + index + '"] kbd',
    )
    if (spare) spare.closest('button')?.click()
    else choose(index)
  } else if (mode === 'menu' && e.code === 'Enter' && document.activeElement === document.body)
    el('start').click()
})
addEventListener('keyup', (e) => {
  if (e.code === 'KeyC' && diveStart !== undefined) diveRelease()
  keys.delete(e.code)
})
// Pointer capture is optional. Browser UI, notifications and Esc can all take it away.
addEventListener('blur', resetInput)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) quietCity()
  display?.reset()
  resetInput()
  previous = performance.now()
})
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === world
  lookButton.setAttribute('aria-pressed', String(locked))
  lookButton.textContent = locked ? 'Esc · Free cursor' : 'Mouse look · X'
  if (locked && (mode !== 'play' || deskOpen() || mux.open || ticket.open))
    return document.exitPointerLock()
  if (mode === 'play' && !mux.open && !ticket.open) {
    brief = 4
    el('brief').textContent = locked
      ? 'Mouse look · WASD to move · Esc releases the cursor'
      : 'Cursor free · Drag to look · X for mouse look'
  }
})
function look(dx: number, dy: number, speed: number) {
  player.yaw -= dx * speed
  player.pitch = MathUtils.clamp(player.pitch - dy * speed, -1.27, 1.36)
}
document.addEventListener('mousemove', (e) => {
  if (mode === 'play' && !wide && document.pointerLockElement === world)
    look(e.movementX, e.movementY, 0.0022)
})
function pointAt(e: PointerEvent) {
  const x = document.pointerLockElement ? 0 : (2 * e.clientX) / innerWidth - 1
  const y = document.pointerLockElement ? 0 : 1 - (2 * e.clientY) / innerHeight
  const active = gardenStop < 0 ? city.stations[shift.targetId].group.position : gate
  const station = gardenStop > 0 ? undefined : active
  return streetAim(city.camera, x, y, player, city.staff.positions[lastNearby], station, gardenStop === 0)
}
function streetClick(e: PointerEvent) {
  if (mode !== 'play' || wide || deskOpen() || lift.moving || climb.moving) return
  const aim = pointAt(e)
  trip.stop()
  if (aim.kind === 'talk') return talk()
  if (aim.kind === 'station') {
    if (gardenStop === 0 ? withinYard(player) === 0 : nearby()) use()
    else trip.route = true
    return
  }
  if (document.pointerLockElement === world) {
    if (!el('use').hidden) use()
    else trip.route = true
    return
  }
  trip.goal = aim
}
world.onpointerdown = (e) => {
  if (mode !== 'play' || wide || deskOpen() || e.button !== 0 || turnId !== -1) return
  if (document.pointerLockElement === world) {
    streetClick(e)
    return
  }
  world.setPointerCapture(e.pointerId)
  turnId = e.pointerId
  dragged = false
  tx = e.clientX
  ty = e.clientY
}
world.onpointermove = (e) => {
  if (mode !== 'play' || wide || deskOpen() || document.pointerLockElement) return
  if (turnId === -1 && e.pointerType === 'mouse') {
    const hit = pointAt(e)
    world.classList.toggle('aiming', hit.kind === 'talk' || hit.kind === 'station')
    return
  }
  if (turnId !== e.pointerId) return
  const dx = e.clientX - tx,
    dy = e.clientY - ty
  if (!dragged) {
    if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 9 : 5)) return
    trip.stop()
    dragged = true
    world.classList.add('dragging')
  }
  look(dx, dy, 0.005)
  tx = e.clientX
  ty = e.clientY
}
world.onpointerup = (e) => {
  if (
    turnId === e.pointerId &&
    !dragged &&
    Math.hypot(e.clientX - tx, e.clientY - ty) < (e.pointerType === 'touch' ? 9 : 5)
  )
    streetClick(e)
}
world.onlostpointercapture = (e) => {
  if (e.pointerId === turnId) release(e)
}
pad.onpointerdown = (e) => {
  trip.stop()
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
  if (e.pointerId === diveId) {
    diveRelease(e.type === 'pointercancel')
    diveId = -1
  }
  if (e.pointerId === riseId) riseId = -1
  if (e.pointerId === turnId) {
    turnId = -1
    world.classList.remove('dragging')
  }
  if (e.pointerId === guideId) {
    steering = false
    guideId = -1
  }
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
  radioStation.off()
  trip.stop()
  wide = !wide
  if (wide && document.pointerLockElement) document.exitPointerLock()
  el('map').classList.toggle('wide', wide)
  el('map').setAttribute('aria-expanded', String(wide))
}
el('map').onclick = () => {
  el('map').blur()
  toggleMap()
}
el('map').onkeydown = (e) => {
  if (e.code === 'Enter' || e.code === 'Space') {
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) toggleMap()
  }
}
let steering = false
let guideId = -1,
  guideStart = 0
const walkButton = el('guide')
// A tap continues to the next station. The original press-and-hold control
// still hands control back immediately on release.
walkButton.onpointerdown = (e) => {
  if (e.button !== 0 || mode !== 'play' || wide || guideId !== -1) return
  guideId = e.pointerId
  guideStart = e.timeStamp
  walkButton.setPointerCapture(e.pointerId)
  if (trip.walking) {
    trip.stop()
    return
  }
  trip.stop()
  steering = true
}
walkButton.onpointerup = (e) => {
  if (guideId !== e.pointerId) return
  if (steering && e.timeStamp - guideStart < 325 && mode === 'play' && !wide) {
    trip.route = true
  }
  release(e)
}
walkButton.onlostpointercapture = (e) => {
  if (guideId === e.pointerId) release(e)
}
walkButton.onclick = (e) => {
  if (e.detail === 0) trip.toggle()
}
el('beacon').onclick = () => {
  if (!wide) {
    trip.stop()
    trip.route = true
  }
}
// Advance bob and shoe strikes together. Keep a small, uneven left/right
// gait even on long guided runs at constant speed. Never catch up missed audio.
let strideScale = 1
function stride(distance: number, dt: number, running: boolean, landing = false, surface?: Surface) {
  const old = player.stride
  const cadence = running ? 3.04 : 1.93
  player.stride += Math.min(distance * 1.49, dt * cadence * Math.PI) * strideScale
  const step = Math.floor(player.stride / Math.PI)
  if (landing || (step !== Math.floor(old / Math.PI) && !player.height)) {
    strideScale = 0.936 + Math.random() * 0.13 + (step % 2 ? 0.028 : -0.028)
    footstep(surface ?? footing(player, city.wetAt), landing ? 'land' : running ? 'run' : 'walk')
  }
}
function splash(x: number, z: number, strength: number, under: boolean) {
  if (!reduced) city.splash(x, z, strength)
  waterSound(strength, under)
}
function poolStep(x: number, z: number, dt: number) {
  const diving = keys.has('KeyC') || diveId >= 0
  const guideOut = steering || trip.route || keys.has('KeyR')
  if (guideOut) stayUnder = false
  swim.step(
    player,
    x,
    z,
    dt,
    city.sim.state.buffers,
    diving || stayUnder,
    keys.has('Space') || riseId >= 0 || (guideOut && !diving),
    splash,
  )
}
function simulate(dt: number) {
  const p = player
  shift.seconds += dt
  if (!wide) rehearsal()?.advance(dt)
  brief -= dt
  p.yaw += (down('ArrowLeft') - down('ArrowRight')) * dt * 2.1
  const dx = down('KeyD') - down('KeyA') + mx,
    dz = down('KeyW') - down('KeyS') + down('ArrowUp') - down('ArrowDown') - my
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(mx, my) > 0.82
  const stair = inStair(p)
  if (dx || dz) trip.stop()
  const guiding = keys.has('KeyR') || steering || trip.route
  const follow = guiding && (gardenStop >= 0 || !nearby()) && !dx && !dz
  if (follow && changeLevel() && viaLift() && dockAt(p) && !p.height) doClimb()
  const ox = p.x,
    oz = p.z
  if (lift.tick(p, dt)) {
    stride(Math.hypot(p.x - ox, p.z - oz), dt, true, false, 'deck')
    if (!lift.moving) {
      routeId = -1
      city.path.reset()
      chime(lift.up ? [392, 523] : [523, 392])
    }
    return
  }
  const speed = swim.wet ? 6.3 : stair ? 8.4 : !inBasin(p) && city.path.boost(shift.seconds) ? 23 : 13.5
  const v = (dt * (run || speed > 14 ? speed : swim.wet ? 3.55 : 6.3)) / Math.max(1, Math.hypot(dx, dz))
  let x = p.x + v * (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw))
  let z = p.z - v * (dz * Math.cos(p.yaw) + dx * Math.sin(p.yaw))
  const spot = trip.step(p, dt, swim.wet ? 3.55 : 6.3)
  if (spot) {
    x = spot.x
    z = spot.z
  }
  const vertical = p.floor
  const airborne = p.height > 0
  const wasClimbing = climb.moving
  if (climb.tick(p, x, z, dt, guiding, city.floor)) {
    if (!film && wasClimbing && climb.onDeck && !climb.moving) {
      p.yaw = (Math.sign(p.x) * Math.PI) / 2
      p.pitch = -0.1
    }
    if (Math.floor(vertical * 2) !== Math.floor(p.floor * 2)) footstep('ladder')
    return
  }
  if (follow) {
    const route = city.nav.route(p, destinationId(), 6, viaLift())
    const goal = destination()
    const next = route[1] ?? goal
    const ahead = route[5] ?? (changeLevel() ? route.at(-1) : undefined) ?? goal
    const align = gardenStop >= 0 && route.length < 4 && Math.hypot(p.x - goal.x, p.z - goal.z) < 3.2
    const yaw = align ? 0 : Math.atan2(p.x - ahead.x, p.z - ahead.z)
    const change = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw))
    p.yaw += change * Math.min(1, dt * 6)
    const pitch = align
      ? gardenStop === 0
        ? 0.18
        : -0.12
      : stair
        ? Math.atan2((ahead.y ?? p.floor) - p.floor, 5) - 0.085
        : 0.035
    p.pitch += (pitch - p.pitch) * dt * 5
    const f = Math.min(1, (dt * speed) / Math.max(0.01, Math.hypot(next.x - p.x, next.z - p.z)))
    x = p.x + f * (next.x - p.x)
    z = p.z + f * (next.z - p.z)
  }
  if (swim.wet) ({ x, z } = swim.glide(p, x, z, dt, follow))
  traverse(city.collision, p, x, z, dt, city.staff.positions, poolStep)
  trip.moved(ox, oz, p, dt)
  if (swim.wet && !inBasin(p)) swim.reset()
  if (!swim.wet) stayUnder = false
  if (!swim.wet)
    stride(Math.hypot(ox - p.x, oz - p.z), dt, run || follow || speed > 14, airborne && !p.height)
}
let diveLog = new DiveLog()
let poolExit = -1
let routeY = NaN,
  routeX = NaN,
  routeZ = NaN,
  routeId = -1,
  lastYaw = NaN,
  lastX = NaN,
  lastZ = NaN,
  lastWide = false,
  mapDirty = true
function hud() {
  const c = destination(),
    goal = destinationId(),
    p = player
  const basin = inBasin(p)
  const pool = el('poolScan')
  pool.hidden = !basin || wide
  el('keys').hidden = basin
  el('dive').hidden = !swim.wet || wide
  el('hud').classList.toggle('submerged', swim.submerged)
  if (!pool.hidden) {
    const hint =
      !swim.wet || swim.shallow
        ? 'Shallows · Move toward the center to dive'
        : swim.submerged
          ? swim.depth.toFixed(1) + ' m under · ' + (mobile ? '↑ to rise' : 'Space to rise · R to exit')
          : mobile
            ? 'Tap Dive · ↑ to rise'
            : 'Tap or hold C to dive · Space to rise · R to exit'
    if (pool.children[2].textContent !== hint) pool.children[2].textContent = hint
    const { title, detail } = poolReading(p.x, p.z, city.sim.state)
    if (pool.children[0].textContent !== title) pool.children[0].textContent = title
    if (pool.children[1].textContent !== detail) pool.children[1].textContent = detail
    const log = el('diveLog')
    const entry = diveLog.read(p.x, p.z, p.yaw, swim.submerged, city.sim.state.buffers, now)
    if (entry.found) chime(diveLog.seen === 7 ? [330, 495, 660] : [330, 440])
    if (log.children[0].textContent !== entry.title) log.children[0].textContent = entry.title
    if (log.children[1].textContent !== entry.detail) log.children[1].textContent = entry.detail
  }
  const marker = withinYard(p)
  const distance = Math.hypot(c.x - p.x, c.z - p.z)
  const close = gardenStop >= 0 ? distance < 0.55 : nearby()
  const reachable = marker >= 0 || (nearby() && gardenStop < 0)
  const actor = climb.moving || lift.moving ? -1 : city.staff.nearest(p)
  const t = el('talk')
  t.hidden = actor < 0
  if (actor >= 0) {
    const id = city.staff.actors[actor].id
    if (lastNearby !== actor) prepareVoice(greeting(id, met.has(id), heard))
    const msg = (mobile ? 'Talk · ' : 'Talk to ') + cast[id][0] + (mobile ? '' : '  [T]')
    if (t.textContent !== msg) t.textContent = msg
  }
  lastNearby = actor
  if (!relay && climb.onDeck && Math.abs(p.x) < 0.8) {
    relay = 1
    chime([392, 523, 784, 1046])
    radioStation.off()
    void voice('relay', true)
  }
  city.relay.visible = !relay
  el('relay').hidden = !climb.onDeck
  if (climb.onDeck)
    el('relay').textContent = relay
      ? 'Relay connected · One penalty covered'
      : 'Reach the cyan relay in the middle'
  const dock = !lift.moving && !p.height && dockAt(p)
  const transfer = el('transfer')
  transfer.hidden = !changeLevel() || !!dock || wide
  if (!transfer.hidden) {
    const access =
      (mobile || innerWidth <= 760 ? 'Use ' : 'L · Switch to ') + (viaLift() ? 'stairs' : 'lift')
    if (transfer.textContent !== access) transfer.textContent = access
  }
  const how = climb.prompt(p),
    b = el('climb')
  b.hidden = !how && !dock
  if (dock) {
    const label =
      (mobile || innerWidth <= 760 ? '' : 'C · ') +
      (dock === topDock ? 'Lift to storage' : 'Lift to street')
    if (b.textContent !== label) b.textContent = label
    ;(b as HTMLButtonElement).disabled = false
  } else if (how) {
    const label = how === 1 ? 'C · Climb' : how === 2 ? 'C · Descend' : 'Walk to ladder'
    if (b.textContent !== label) b.textContent = label
    ;(b as HTMLButtonElement).disabled = how === 3
  }
  const beacon = el('beacon')
  const run = rehearsal()
  field.update(run, wide || (brief > 0 && (mobile || innerWidth <= 760) && run?.state === 'idle'))
  el('brief').hidden = wide || (!radioStation.active && (brief <= 0 || close))
  const action = el('use')
  action.hidden = !reachable || wide
  const spares = pg19 && !shift.index && !shift.phase && shift instanceof Recovery && !shift.study.step
  if (spares && el('hud').classList.contains('openingWalk')) {
    const cue = basin
      ? 'Optional · Dive to log three frames'
      : reachable
        ? '2 / 3   ·   Inspect spares below'
        : trip.walking || steering
          ? '1 / 3   ·   Walking to Backend Row…'
          : '1 / 3   ·   Use the gold Walk button'
    if (el('go').textContent !== cue) el('go').textContent = cue
  }
  const actionId = spares && marker < 0 ? 'spares' : String(marker)
  if (reachable && action.dataset.marker !== actionId) {
    action.dataset.marker = actionId
    action.innerHTML =
      (marker < 0
        ? spares
          ? 'Inspect spares'
          : 'Open terminal'
        : marker === 0
          ? 'Open contest register'
          : 'Inspect marker 0' + marker) + ' <kbd>E</kbd>'
  }
  beacon.hidden = close || lift.moving
  const clock = timer() + '   •   ' + shift.score + ' PT' + (relay === 1 ? '   •   RELAY' : '')
  if (el('clock').textContent !== clock) el('clock').textContent = clock
  const xCell = Math.round(p.x),
    zCell = Math.round(p.z)
  const yCell = Math.round(p.floor)
  if (
    basin !== poolExit >= 0 ||
    routeY !== yCell ||
    routeX !== xCell ||
    routeZ !== zCell ||
    routeId !== goal
  ) {
    routeY = yCell
    const flight = Math.min(7, Math.floor(Math.max(0, -p.floor) / rise) + 1)
    const here = lift.moving
      ? 'Lift ' + (lift.up ? '↑ ' : '↓ ') + yCell + ' m'
      : inStair(p) && p.x >= 65
        ? 'Stairs ' + flight + '/7 · ' + yCell + ' m'
        : p.floor < -5
          ? 'Storage · −52 m'
          : Math.abs(p.x - gate.x) < 8 && p.z <= gate.z + 6.75 && p.z >= gate.z - 18
            ? 'Patch Graveyard'
            : streetAt(p.x, p.z)
    const title = p.floor < -5 ? 'PGSimCity / Storage' : 'PGSimCity / Streets'
    if (el('atlasTitle').textContent !== title) el('atlasTitle').textContent = title
    if (el('street').textContent !== here) el('street').textContent = here
    if (routeId !== goal) el('mapGoal').textContent = '◆ ' + c.area
    points = lift.moving ? [] : city.nav.route(p, goal, 4000, viaLift())
    poolExit = basin ? points.findIndex((q) => !inPool(q.x, q.z)) : -1
    routeX = xCell
    routeZ = zCell
    routeId = goal
    mapDirty = true
  }
  if (
    mapDirty ||
    wide !== lastWide ||
    p.yaw !== lastYaw ||
    Math.abs(lastX - p.x) + Math.abs(lastZ - p.z) > 0.2
  ) {
    city.nav.draw(map, p, goal, points, wide, advanced)
    lastWide = wide
    lastX = p.x
    lastZ = p.z
    lastYaw = p.yaw
    mapDirty = false
  }
  if (basin || close || lift.moving || climb.moving || climb.onDeck) city.path.clear()
  else city.path.update(p, points, goal, shift.seconds)
  const boost = el('boost')
  boost.hidden =
    basin || close || lift.moving || inStair(p) || (!city.path.ready && !city.path.boost(shift.seconds))
  boost.textContent = city.path.ready
    ? mobile
      ? 'Tap ↑ to boost'
      : 'SPACE  /  Boost now'
    : '»  SPEED BOOST  × ' + pulses
  if (close && trip.route) trip.stop()
  if (close && steering) steering = false
  const handsFree = trip.walking || steering
  walkButton.hidden = close || wide || lift.moving || !!document.pointerLockElement
  const short = innerWidth < 355 || ((innerWidth <= 760 || mobile) && c.area.length > 12)
  const label = handsFree
    ? steering
      ? 'Walking…'
      : 'Stop walking'
    : basin
      ? 'Swim out'
      : short
        ? 'Walk to goal'
        : 'Walk to ' + (gardenStop > 0 ? 'marker 0' + gardenStop : c.area)
  if (walkButton.textContent !== label) walkButton.textContent = label
  walkButton.classList.toggle('walking', handsFree)
  el('streetHelp').hidden =
    wide || basin || !!document.pointerLockElement || !el('hud').classList.contains('openingWalk')
  const mark = el('walkPoint')
  const spot = trip.goal
  mark.hidden = true
  if (spot?.kind === 'walk' && !wide) {
    projection.set(spot.x, p.floor + 0.08, spot.z).project(city.camera)
    if (projection.z < 1 && projection.z > 0) {
      mark.style.left = 50 + projection.x * 50 + '%'
      mark.style.top = 50 - projection.y * 50 + '%'
      mark.hidden = false
    }
  }
  if (close || lift.moving) return
  const target =
    poolExit >= 0
      ? points[poolExit]
      : points.length > 18
        ? points[inStair(p) ? 6 : 13]
        : changeLevel()
          ? (points.at(-1) ?? c)
          : c
  const delta = Math.atan2(target.x - p.x, p.z - target.z) + p.yaw
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
  projection
    .set(
      target.x,
      target === c
        ? gardenStop >= 0
          ? 1.95
          : city.stations[shift.targetId].group.position.y + 3.4
        : poolExit >= 0
          ? poolStart.floor + 1.2
          : (target.y ?? p.floor) + 1.2,
      target.z,
    )
    .project(city.camera)
  const edge = Math.abs(angle) > Math.PI / 2 || Math.abs(projection.x) > 0.85
  const x = edge ? Math.sign(angle) * (basin ? 0.69 : 0.84) : projection.x
  beacon.style.left = 50 + x * 50 + '%'
  // Keep the next waypoint above the green kiosk until the player leaves.
  const leaving =
    (shift.index > 0 || shift.phase > 0) &&
    gardenStop < 0 &&
    Math.hypot(p.x - departure.x, p.z - departure.z) < 3.5
  const top =
    leaving && !basin && !edge && Math.abs(x) < Math.max(0.32, (0.35 * innerHeight) / innerWidth)
      ? innerHeight <= 550
        ? 41
        : innerWidth < innerHeight
          ? 37
          : 34
      : 50 - projection.y * 50
  beacon.style.top = MathUtils.clamp(top, basin ? 40 : 34, basin ? 52 : 83) + '%'
  const toAccess = changeLevel()
  const meters = toAccess
    ? viaLift()
      ? points.length
      : points.findIndex((a) => (p.floor < -5 ? a.y !== bottom : a.y !== undefined))
    : Math.max(distance, points.length + 1)
  el('meters').textContent =
    (edge && x < 0 ? '◀ ' : '') +
    (basin ? 'Exit · ' : toAccess ? (viaLift() ? 'Lift · ' : 'Stairs · ') : '') +
    Math.ceil(Math.max(1, basin ? poolExit : meters)) +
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
const missionReading = el('legend').appendChild(document.createElement('div'))
missionReading.id = 'missionReading'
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
  const below = player.floor < -5
  const scan = el('storageScan')
  if (scope.dataset.level !== (below ? 'storage' : 'street')) {
    scope.dataset.level = below ? 'storage' : 'street'
    scope.innerHTML = '<kbd>Q</kbd> ' + (below ? 'Inspect storage' : 'Traffic')
  }
  scan.hidden = !reading || wide || !below
  if (!scan.hidden) {
    const component = city.registry.get(storageReading(player))
    const name = 'City model  /  ' + (component?.name ?? 'Storage')
    const data = component?.readout?.(city.sim.state) ?? ''
    if (scan.children[0].textContent !== name) scan.children[0].textContent = name
    if (scan.children[1].textContent !== data) scan.children[1].textContent = data
  }
  if (reading && !wide && !below) {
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
  el('legend').hidden = !reading || wide || below
  if (reading && !wide && !below && !shift.done && attempt.run === shift) {
    const signal = circuit(attempt)
    const message = signal.source + ' → ' + signal.destination + ' · ' + signal.value
    if (missionReading.textContent !== message) missionReading.textContent = message
  }
}
function draw() {
  if (stationView) {
    const { site, flow, light } = stationView
    if (platform) {
      const age = reduced ? 6 : Math.max(0, now - platform.start)
      const { status } = expressState(age)
      if (platform.label.textContent !== status) platform.label.textContent = status
      const side = stationLayout(innerWidth, innerHeight) === 'side'
      const left = side ? panel.getBoundingClientRect().right : 0
      const top = side ? innerHeight : Math.max(90, panel.getBoundingClientRect().top)
      const view = Math.max((5.5 * innerHeight) / top, (6.1 * innerHeight) / (innerWidth - left))
      cameraPose(
        2.24,
        12.27,
        railZ + 9.7,
        0.325,
        -0.115,
        Math.min(134, (Math.atan2(view * 0.5, 6.1) * 360) / Math.PI),
      )
      city.camera.setViewOffset(
        innerWidth,
        innerHeight,
        -left / 2,
        (innerHeight - top) / 2,
        innerWidth,
        innerHeight,
      )
      city.render(now, shift.index, site, false, advanced, light, age)
      return
    }
    const zone = city.stations[site].group
    const p = player
    const dx = p.x - zone.position.x,
      dz = p.z - zone.position.z
    const lens = stationLens(
      innerWidth,
      innerHeight,
      Math.hypot(dx, dz),
      innerWidth < 1000 ? panel.offsetHeight : 0,
    )
    cameraPose(p.x, p.floor + 1.61 + p.height, p.z, Math.atan2(dx, dz), lens.pitch, lens.fov)
    city.camera.setViewOffset(innerWidth, innerHeight, lens.offsetX, lens.offsetY, innerWidth, innerHeight)
    city.flights.mission(zone, flow)
    city.render(now, shift.index, site, false, advanced, light)
    return
  }
  if (mode === 'play') {
    const p = player
    // Leave room for the full inscription on portrait displays. Widen
    // gradually on approach so following a route never snaps the lens.
    const aspect = city.camera.aspect
    const width =
      aspect < 0.75 && p.floor > -5
        ? (1 - MathUtils.smoothstep(Math.hypot(p.x - gate.x, p.z - gate.z + 9), 16, 29)) *
          MathUtils.clamp((0.75 - aspect) * 94, 0, 33)
        : 0
    cameraPose(
      p.x,
      p.floor +
        swim.eye +
        p.height +
        (reduced ? 0 : swim.wet ? Math.sin(now * 2.2) * 0.022 : Math.sin(p.stride) * 0.035),
      p.z,
      p.yaw,
      p.pitch,
      70 + width,
    )
    hud()
  } else if (mode === 'dialogue') {
    const volume = voiceLevel()
    city.staff.speaking(reduced ? 0 : volume)
    el('level').style.transform = 'scaleX(' + (reduced ? 0.2 : 0.04 + 0.96 * volume) + ')'
    const a = city.staff.actors[speaker],
      p = player,
      d = Math.hypot(p.x - a.x, p.z - a.z)
    const portrait = innerWidth < 740
    const fov = MathUtils.clamp(Math.atan((portrait ? 1.6 : 1.16) / d) * 115, 18, 90)
    // At shoulder distance frame the visor. Ease down to a wider portrait
    // with distance, keeping the eye at the player's actual position.
    const near = MathUtils.smoothstep(d, 0.75, 1.75)
    const drop = portrait ? MathUtils.lerp(0.19, 0.65, near) : MathUtils.lerp(0.06, 0.35, near)
    const bias = portrait
      ? 0
      : Math.atan(MathUtils.lerp(0.39, 0.44, near) * city.camera.aspect * Math.tan((fov * Math.PI) / 360))
    cameraPose(
      p.x,
      p.floor + 1.61,
      p.z,
      Math.atan2(p.x - a.x, p.z - a.z) - bias,
      Math.atan2(a.y - p.floor - drop, d),
      fov,
    )
  } else if (mode === 'menu' || mode === 'loading') {
    const portrait = innerWidth / innerHeight < 0.89
    const sway = reduced ? 0 : Math.sin(now * 0.22)
    if (portrait) cameraPose(0, 1.3, -176, Math.PI - 0.09 + sway * 0.05, 0.24, 81)
    else cameraPose(-3.45 + sway * 0.55, 1.72, -176, Math.PI + 0.394 + sway * 0.018, 0.135, 63)
  }
  // While the player takes the stairs the empty cage answers the
  // approaching level, without popping between docks in the distance.
  city.cage.position.y = lift.moving
    ? lift.y
    : MathUtils.lerp(shaft.y, bottom, MathUtils.smoothstep(-player.floor, 14, 38))
  if (mode === 'play' && !shift.done && attempt.run === shift) {
    const zone = city.stations[shift.targetId].group
    const fieldState = rehearsal()?.state
    const state = fieldState && fieldState !== 'idle' ? circuit(attempt).state : trafficState
    city.flights.mission(zone, state)
  } else city.flights.mission()
  city.render(now, shift.index, shift.targetId, mode === 'menu' || mode === 'loading', advanced)
  if (!film && mode !== 'loading') {
    const ride =
      lift.moving && lift.y < shaft.y && lift.y > bottom ? (lift.up ? 'rise' : 'lower') : undefined
    hearCity(now, city.camera.position, city.sim.state, ride, city.flights)
    for (const step of city.staff.steps) passingStep(step, city.camera.position)
  }
  if (mode === 'play') flightLabels()
}
let clockStart: number | undefined
document.addEventListener('visibilitychange', () => {
  clockStart = undefined
})
function consoleClock(t: number) {
  if (difficulty !== 'hard' || mode !== 'terminal' || shift.recovered || document.hidden) return
  if (clockStart !== undefined) attempt.tick((t - clockStart) / 1000)
  clockStart = t
  if (attempt.timedOut) {
    chime([196, 147])
    return endAttempt(
      'The incident deadline passed before you could verify the fix. Your retry starts with a fresh clock.',
    )
  }
  const box = el('deadline')
  if (!box) return
  const label = box.querySelector('b')!
  const next = countdown(attempt.remaining)
  if (label.textContent !== next) label.textContent = next
  box.classList.toggle('urgent', attempt.remaining <= 30)
}
let previous = 0
function frame(t: number) {
  if (deskOpen()) {
    previous = t
    requestAnimationFrame(frame)
    return
  }
  consoleClock(t)
  if (ticket.open || mux.open) {
    const clock = (mux.open ? mux : ticket).querySelector('time')
    if (clock) clock.textContent = countdown(attempt.remaining)
    previous = t
    requestAnimationFrame(frame)
    return
  }
  // Keep the field station in view without charging the player's movement,
  // rehearsal or adaptive resolution clocks for time spent reading.
  if (
    stationView &&
    !document.hidden &&
    (platform || stationLayout(innerWidth, innerHeight) !== 'compact')
  ) {
    if (!lastRender || t - lastRender >= 1000 / 24 - 1) {
      now += lastRender ? Math.min((t - lastRender) / 1000, 0.1) : 0
      lastRender = t
      draw()
    }
    previous = t
    requestAnimationFrame(frame)
    return
  }
  // The title has only a slow camera drift. Leave GPU headroom for the city.
  if (mode === 'menu' && t - previous < 1000 / 30 - 1) {
    requestAnimationFrame(frame)
    return
  }
  const elapsed = (t - previous) * 0.001
  previous = t
  if (!document.hidden && (mode === 'play' || mode === 'menu' || mode === 'dialogue')) {
    let dt = Math.min(elapsed, 0.12)
    now += dt
    if (mode === 'play') {
      while (dt > 0) {
        const tick = Math.min(dt, 0.02)
        simulate(tick)
        dt -= tick
      }
    }
    // A size change clears WebGL's default framebuffer. Choose the next size
    // before drawing so Auto never presents the newly cleared surface.
    display?.frame(t, mode === 'play')
    draw()
  }
  requestAnimationFrame(frame)
}
export async function init(loader: Loader) {
  theme = loader.theme
  if (!film) loadCityAudio()
  loader.report('Loading typefaces')
  await Promise.all([
    document.fonts.load('800 80px "Barlow Condensed"'),
    document.fonts.load('500 20px "IBM Plex Mono"'),
  ])
  await loader.stage('map', 'Building the city districts')
  const viewport = world.appendChild(document.createElement('div'))
  viewport.id = 'viewport'
  city = await buildCity(viewport, film, loader)
  if (!film) display = graphics(city.gfx, viewport, el('fps'))
  player.floor = city.floor(spawn.x, spawn.z)
  if (import.meta.env.DEV && film) {
    setMode('film')
    const { createLens } = await import('./lens')
    const { aerialRig } = await import('./aerial')
    Object.assign(window, {
      studio: {
        city,
        cameraPose,
        climb,
        lift,
        talk,
        study: (index: number, seed = 42, level: Difficulty = 'medium') => {
          difficulty = level
          const run = new Recovery(index, seed, false, true)
          shift = run
          attempt = new Attempt(campaign, run, level)
          return run
        },
        swapPreview: () => attempt.gate?.swapPreview,
        tickClock: (seconds: number) => {
          attempt.tick(seconds)
          const timer = panel.querySelector('#deadline b')
          if (timer) timer.textContent = countdown(attempt.remaining)
        },
        lab: (index: number, seed = 42) => (shift = new Recovery(index, seed)),
        lens: () => createLens(city.gfx, city.collision),
        aerial: () => aerialRig(city),
        player,
        swim,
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
  await loader.stage('render', 'Rendering Backend Row')
  if (!shift.single) load()
  if (advanced)
    city.stations[shift.targetId].assign(
      shift.current.name + ' / ' + shift.alarm,
      zero(shift.index + 1) + 'A',
    )
  const start = el('start') as HTMLButtonElement
  now = 1.25
  draw()
  await new Promise(requestAnimationFrame)
  await loader.ready()
  const early = el('preboard') as HTMLDialogElement
  if (early.open) await new Promise((resolve) => early.addEventListener('close', resolve, { once: true }))
  start.disabled = false
  function titleButtons() {
    const resumeSlot = !shift.single && checkpoint(campaign, difficulty)
    returning = !!resumeSlot
    const index = resumeSlot ? resumeSlot.index : shift.single ? shift.index : 0
    const detour = visitGarden ? 'graveyard' : visitPool && shift.single ? 'pool' : undefined
    if (!visitGarden) prepareVoice(linesFor(0, campaign, index, 0, false)[3])
    welcome(el('welcome'), campaign, index, shift.single, sqlEntry() ? 'sql' : detour)
    start.children[0].textContent = sqlEntry()
      ? 'Open SQL challenge'
      : detour === 'graveyard'
        ? 'Visit graveyard'
        : detour === 'pool'
          ? 'Visit Buffer Pool'
          : returning
            ? 'Resume shift'
            : shift.single
              ? 'Start request ' + zero(index + 1)
              : 'Start solving'
    el('fresh').hidden = !returning
  }
  levelPicker(el('titleLevel'), difficulty, (level) => {
    difficulty = level
    titleButtons()
  })
  titleButtons()
  const dock = el('dispatchDock').querySelector('nav')!
  for (const [i, key] of (Object.keys(campaigns) as Campaign[]).entries()) {
    const b = document.createElement('button')
    b.dataset.route = key
    b.setAttribute('aria-haspopup', 'dialog')
    b.setAttribute('aria-current', String(key === campaign))
    b.innerHTML =
      '<span>' +
      zero(i + 1) +
      '</span><strong>' +
      campaigns[key].title +
      '</strong><small>' +
      campaigns[key].list.length +
      ' requests</small><b>↗</b>'
    b.onclick = () => chooseMission(key)
    dock.append(b)
  }
  if (mode === 'loading') {
    watchSpeaker(el('sound'))
    setMode('menu')
    if (queued) startRun(queued.key, queued.index, true, queued.level)
    else if (search.has('missions')) chooseMission()
    else if (search.has('lab')) showLab(campaign)
  }
  previous = performance.now()
  requestAnimationFrame(frame)
}
