import { script } from './dialogue'
import { audioDevice, audible, toggleMaster } from './audioDevice'
import { locationAudio, preloadDistricts } from './locations'
import type { Activity, Ear, Ride, Fleet } from './acoustics'
import { shoes, preloadShoes } from './foley'
import type { Motion, Surface } from './footing'
let ctx: AudioContext, bus: GainNode, ambience: GainNode
let locations: ReturnType<typeof locationAudio> | undefined
let playShoe: ReturnType<typeof shoes>
let lastStep = -1
export { audible }
export let footstepsOn = true
export let ambienceOn = true
try {
  footstepsOn = localStorage.getItem('nightshift.steps') !== 'off'
  ambienceOn = localStorage.getItem('nightshift.ambience') !== 'off'
} catch {}
export function toggleLayer(layer: 'steps' | 'ambience') {
  if (layer === 'steps') footstepsOn = !footstepsOn
  else ambienceOn = !ambienceOn
  const enabled = layer === 'steps' ? footstepsOn : ambienceOn
  try {
    localStorage.setItem('nightshift.' + layer, enabled ? 'on' : 'off')
  } catch {}
  mix()
}
export function wakeAudio() {
  if (!audible || typeof AudioContext === 'undefined' || ctx?.state === 'running') return
  if (!ctx) {
    ctx = audioDevice()
    // Chrome can report a device error shortly after a successful start,
    // then suspend the context. Retry just that failure, on the same output.
    // Ordinary suspensions still wait for input. Never retry while muted.
    let retries = 0
    ctx.addEventListener('error', () => {
      if (retries >= 2 || !audible || document.hidden || trailer) return
      const delay = retries++ ? 1250 : 300
      setTimeout(() => {
        if (!document.hidden && !trailer && audible && ctx.state === 'suspended') wakeAudio()
      }, delay)
    })
    bus = ctx.createGain()
    bus.connect(ctx.destination)
    ambience = ctx.createGain()
    ambience.connect(bus)
    playShoe = shoes(ctx)
    locations = locationAudio(ctx, ambience)
  }
  mix()
  if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {})
}
export function switchAudio(playing?: boolean) {
  toggleMaster(playing)
  if (audible) wakeAudio()
  else stopVoice()
  if (!ctx) return
  mix()
  if (audible) chime([330, 495])
}
export function chime(notes: number[]) {
  if (!audible || ctx?.state !== 'running') return
  // A low, short double tap for a rejected choice, a glassy click at
  // a console and a longer bell tail when an incident is resolved.
  const descending = notes.at(-1)! < notes[0]
  const spacing = descending ? 0.155 : notes.length > 2 ? 0.109 : 0.084
  notes.forEach((n, i) => {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * spacing
    tone.frequency.value = n
    const tail = descending ? 0.26 : notes.length > 2 && i === notes.length - 1 ? 0.79 : 0.37
    tone.type = descending ? 'triangle' : 'sine'
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(i ? 0.073 : 0.079, t + 0.018)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + tail)
    tone.connect(gain).connect(bus)
    tone.start(t)
    tone.stop(t + tail + 0.01)
    if (!descending) {
      const bell = ctx.createOscillator(),
        tap = ctx.createGain()
      bell.frequency.value = n * (notes.length > 2 ? 3 : 2)
      tap.gain.setValueAtTime(0.0001, t)
      tap.gain.exponentialRampToValueAtTime(0.023, t + 0.008)
      tap.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
      bell.connect(tap).connect(bus)
      bell.start(t)
      bell.stop(t + 0.14)
    }
  })
}
export function waterSound(power: number, under: boolean) {
  if (audible && ambienceOn && !trailer && ctx?.state === 'running') locations?.splash(power, under)
}
export function footstep(surface: Surface, motion: Motion = 'walk') {
  if (!audible || !footstepsOn || ctx?.state !== 'running') return
  const t = ctx.currentTime
  if (t - lastStep < 0.21 && motion !== 'land') return
  lastStep = t
  playShoe(bus, surface, motion, 0.83)
  if (motion === 'land') playShoe(bus, 'scuff', 'walk', 0.46, 0.078)
}

type Position = { x: number; y: number; z: number }
export function passingStep(at: Position, eye: Position) {
  if (!audible || !footstepsOn || ctx?.state !== 'running' || trailer) return
  const distance = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z)
  if (distance < 9) playShoe(bus, 'crew', 'pass', 0.38 * (1 - distance / 9))
}

// Pre-rendered performances. Only the selected line and the next nearby
// greeting are downloaded. Cap decoded PCM to a handful of recent clips.
const decoded = new Map<string, Promise<AudioBuffer>>()
let utterance: AudioBufferSourceNode | undefined
let meter: AnalyserNode | undefined
const samples = new Uint8Array(256)
let ticket = 0
let trailer = false
let level = 0
export let spoken = true
try {
  spoken = localStorage.getItem('nightshift.dialogue') !== 'text'
} catch {}
export function toggleSpeech() {
  spoken = !spoken
  if (!spoken) stopVoice()
  try {
    localStorage.setItem('nightshift.dialogue', spoken ? 'voice' : 'text')
  } catch {}
}
function mix() {
  if (!ctx) return
  if (!audible || trailer || !ambienceOn) locations?.quiet()
  const t = ctx.currentTime
  bus.gain.cancelScheduledValues(t)
  // Only district sounds get softer during speech. The player still
  // needs to hear footsteps, alarms and terminal acknowledgements.
  bus.gain.setTargetAtTime(trailer || !audible ? 0 : 1, t, 0.018)
  ambience.gain.cancelScheduledValues(t)
  ambience.gain.setTargetAtTime(
    !ambienceOn ? 0 : utterance ? 0.8 : 1.4,
    t,
    !ambienceOn || utterance ? 0.045 : 0.16,
  )
}
function readClip(key: string) {
  const cached = decoded.get(key)
  if (cached) return cached
  // A changed spoken line must not play stale audio from a previous release.
  let stamp = 0
  for (const letter of script[key].text) stamp = Math.imul(31, stamp) + letter.charCodeAt(0)
  const version = (script[key].actor === 7 ? 'teo4-' : 'dispatch3-') + (stamp >>> 0).toString(36)
  const req = fetch('./voices/' + key + '.mp3?v=' + version)
    .then((response) => {
      if (!response.ok) throw Error('Voice unavailable')
      return response.arrayBuffer()
    })
    .then((bytes) => audioDevice().decodeAudioData(bytes))
  if (decoded.size >= 10) decoded.delete(decoded.keys().next().value!)
  decoded.set(key, req)
  req.catch(() => {
    if (decoded.get(key) === req) decoded.delete(key)
  })
  return req
}
export function prepareVoice(key: string) {
  if (audible && spoken && !trailer && typeof AudioContext !== 'undefined') void readClip(key)
}
export function stopVoice() {
  ticket++
  if (utterance) {
    utterance.onended = null
    utterance.stop()
    utterance.disconnect()
    utterance = undefined
  }
  meter?.disconnect()
  meter = undefined
  level = 0
  mix()
}
export function voiceLevel() {
  if (!meter) return 0
  meter.getByteTimeDomainData(samples)
  let sum = 0
  for (const v of samples) sum += (v - 128) ** 2
  level = Math.max(level * 0.82, Math.min(1, 0.11 * Math.sqrt(sum / samples.length)))
  return level
}
export async function voice(key: string, radio: boolean, state?: (s: string) => void) {
  stopVoice()
  if (!audible || !spoken || !ctx || trailer) return
  const id = ticket
  state?.('Loading')
  try {
    const buffer = await readClip(key)
    if (id !== ticket) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const tap = ctx.createAnalyser()
    tap.fftSize = samples.length
    src.connect(tap)
    const channel = ctx.createGain()
    channel.gain.value = radio ? 0.77 : 0.74
    channel.connect(ctx.destination)
    if (radio) {
      // Dispatch is a separate channel, with clear consonants and restrained filtering.
      const high = ctx.createBiquadFilter(),
        low = ctx.createBiquadFilter()
      high.type = 'highpass'
      high.frequency.value = 165
      low.type = 'lowpass'
      low.frequency.value = 6800
      tap.connect(high).connect(low).connect(channel)
    } else {
      tap.connect(channel)
    }
    utterance = src
    meter = tap
    src.onended = () => {
      if (id !== ticket) return
      utterance = undefined
      meter = undefined
      level = 0
      mix()
      state?.('Replay')
    }
    src.start()
    mix()
    state?.('Playing')
  } catch {
    if (id !== ticket) return
    stopVoice()
    state?.('Retry')
  }
}
export function trailerAudio(playing: boolean) {
  trailer = playing
  if (playing) stopVoice()
  else mix()
}

export function loadCityAudio() {
  if (footstepsOn && audible) void preloadShoes()
  if (ambienceOn && audible) void preloadDistricts()
}
export function quietCity() {
  locations?.quiet()
}
export function hearCity(t: number, eye: Ear, sim: Activity, ride?: Ride, fleet?: Fleet) {
  if (!audible || !ambienceOn || trailer || ctx?.state !== 'running') return
  locations?.update(t, eye, sim, ride, fleet)
}
export function departTrain() {
  if (!audible || !ambienceOn || trailer || ctx?.state !== 'running') return
  return locations?.express()
}
