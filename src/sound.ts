import { carriageX } from './rail'
let ctx: AudioContext, bus: GainNode, noise: AudioBuffer
export let audible = true
export function wakeAudio() {
  if (!audible || typeof AudioContext === 'undefined' || ctx?.state === 'running') return
  if (!ctx) {
    ctx = new AudioContext()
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
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const hiss = ctx.createBufferSource()
    hiss.buffer = noise
    hiss.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1400
    const gain = ctx.createGain()
    gain.gain.value = 0.145
    hiss.connect(filter).connect(gain).connect(bus)
    hiss.start()
    for (const f of [55, 82.41, 110.3, 164.8]) {
      const tone = ctx.createOscillator(),
        gain = ctx.createGain()
      tone.frequency.value = f
      gain.gain.value = 0.024
      tone.connect(gain).connect(bus)
      tone.start()
    }
  }
  mix()
  if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {})
}
export function switchAudio() {
  audible = !audible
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
    gain.gain.exponentialRampToValueAtTime(0.113, t + 0.016)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6)
    tone.connect(gain).connect(bus)
    tone.start(t)
    tone.stop(t + 0.65)
  })
}
export function footstep() {
  if (!audible || ctx?.state !== 'running') return
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain()
  src.buffer = noise
  const t = ctx.currentTime
  filter.frequency.value = 280
  gain.gain.setValueAtTime(0.37, t)
  gain.gain.exponentialRampToValueAtTime(0.002, t + 0.14)
  src.connect(filter).connect(gain).connect(bus)
  src.start(t, Math.random())
  src.stop(t + 0.15)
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
  const t = ctx.currentTime
  bus.gain.cancelScheduledValues(t)
  bus.gain.setTargetAtTime(trailer || !audible ? 0 : utterance ? 0.33 : 0.68, t, utterance ? 0.045 : 0.18)
}
function readClip(key: string) {
  const cached = decoded.get(key)
  if (cached) return cached
  const req = fetch('./voices/' + key + '.mp3')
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
    channel.gain.value = radio ? 0.96 : 0.92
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
      // Quiet early reflections off opposite walls, under the direct signal.
      for (const [time, pan, gain] of [
        [0.024, -0.6, 0.061],
        [0.041, 0.7, 0.042],
      ]) {
        const delay = ctx.createDelay(0.06),
          side = ctx.createStereoPanner(),
          wet = ctx.createGain()
        delay.delayTime.value = time
        side.pan.value = pan
        wet.gain.value = gain
        tap.connect(delay).connect(side).connect(wet).connect(channel)
      }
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

// The nearest carriage passes over the listener. Wheel noise is filtered
// from the existing rain buffer and follows the train through the stereo field.
let rail: { gain: GainNode; pan: StereoPannerNode; wheels: BiquadFilterNode } | undefined
let lastRail = -Infinity
export function railSound(t?: number, eye?: { x: number; z: number; y: number }, yaw = 0) {
  if (!ctx) return
  const at = ctx.currentTime
  if (t === undefined || !eye || !audible || trailer) {
    if (rail) rail.gain.gain.setTargetAtTime(0, at, 0.08)
    lastRail = -Infinity
    return
  }
  if (t - lastRail < 0.05 && t >= lastRail) return
  lastRail = t
  const x = carriageX(t) - eye.x
  const dx = Math.sign(x) * Math.max(0, Math.abs(x) - 29)
  const dz = -159 - eye.z
  const distance = Math.hypot(dx, dz, 10.4 - eye.y)
  if (distance > 78) {
    if (rail && rail.gain.gain.value > 0.0001) rail.gain.gain.setTargetAtTime(0, at, 0.2)
    return
  }
  if (!rail) {
    const src = ctx.createBufferSource(),
      pan = ctx.createStereoPanner(),
      gain = ctx.createGain()
    gain.gain.value = 0
    src.buffer = noise
    src.loop = true
    src.playbackRate.value = 0.68
    const wheels = ctx.createBiquadFilter(),
      axle = ctx.createBiquadFilter()
    wheels.type = axle.type = 'bandpass'
    wheels.Q.value = 1.15
    axle.frequency.value = 96
    axle.Q.value = 0.66
    src.connect(wheels).connect(gain)
    src.connect(axle).connect(gain)
    gain.connect(pan).connect(bus)
    src.start()
    rail = { gain, pan, wheels }
  }
  const speed = Math.abs(Math.cos(t * 0.187))
  const joint = Math.pow(Math.max(0, Math.cos(x * 1.022)), 6)
  const nearby = Math.max(0, 1 - distance / 78)
  rail.gain.gain.setTargetAtTime(nearby * nearby * speed * (0.63 + 0.43 * joint), at, 0.04)
  rail.wheels.frequency.setTargetAtTime(220 + speed * 315 + joint * 107, at, 0.05)
  rail.pan.pan.setTargetAtTime(
    (0.84 * (dx * Math.cos(yaw) - dz * Math.sin(yaw))) / Math.max(distance, 1),
    at,
    0.075,
  )
}
