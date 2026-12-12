import { audioDevice, audible, toggleMaster } from './audioDevice'
import { locationAudio, preloadDistricts } from './locations'
import type { Activity, Ear } from './acoustics'
import { shoes, type Step } from './foley'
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
export function switchAudio() {
  toggleMaster()
  if (audible) wakeAudio()
  else stopVoice()
  if (!ctx) return
  mix()
  if (audible) chime([330, 495])
}
export function chime(notes: number[]) {
  if (!audible || ctx?.state !== 'running') return
  notes.forEach((n, i) => {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * 0.12
    tone.frequency.value = n
    tone.type = 'sine'
    gain.gain.setValueAtTime(0.001, t)
    gain.gain.exponentialRampToValueAtTime(0.085, t + 0.035)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6)
    tone.connect(gain).connect(bus)
    tone.start(t)
    tone.stop(t + 0.65)
  })
}
export function footstep(kind: Step = 'street') {
  if (!audible || !footstepsOn || ctx?.state !== 'running') return
  const t = ctx.currentTime
  if (t - lastStep < 0.23) return
  lastStep = t
  playShoe(bus, kind)
}

type Position = { x: number; y: number; z: number }
export function passingStep(at: Position, eye: Position) {
  if (!audible || !footstepsOn || ctx?.state !== 'running' || trailer) return
  const distance = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z)
  if (distance < 9) playShoe(bus, 'street', 0.3 * (1 - distance / 9))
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
    !ambienceOn ? 0 : utterance ? 0.57 : 1,
    t,
    !ambienceOn || utterance ? 0.045 : 0.16,
  )
}
function readClip(key: string) {
  const cached = decoded.get(key)
  if (cached) return cached
  const req = fetch('./voices/' + key + '.mp3?v=storage')
    .then((response) => {
      if (!response.ok) throw Error('Voice unavailable')
      return response.arrayBuffer()
    })
    .then((bytes) => ctx.decodeAudioData(bytes))
  if (decoded.size >= 10) decoded.delete(decoded.keys().next().value!)
  decoded.set(key, req)
  req.catch(() => {
    if (decoded.get(key) === req) decoded.delete(key)
  })
  return req
}
export function prepareVoice(key: string) {
  if (ctx && audible && spoken && !trailer) void readClip(key)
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
  if (ambienceOn && audible) void preloadDistricts()
}
export function quietCity() {
  locations?.quiet()
}
export function hearCity(t: number, eye: Ear, sim: Activity) {
  if (!audible || !ambienceOn || trailer || ctx?.state !== 'running') return
  locations?.update(t, eye, sim)
}
