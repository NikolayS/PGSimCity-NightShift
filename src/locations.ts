import { renderPass, sampleRate, type Pass } from './flyby'
import recording from './districts.mp3?url'
import cues from './cues.json'
import {
  CityCues,
  proximity,
  sources,
  type Activity,
  type Ear,
  type Place,
  type Fleet,
  type Ride,
} from './acoustics'

type Playing = {
  source: AudioBufferSourceNode
  gain: GainNode
  filter: BiquadFilterNode
  place: Place
  level: number
}

let soundtrack: Promise<ArrayBuffer | undefined> | undefined
// Fetch in parallel with city construction. Neither decoding nor a missing
// recording can delay the opening screen, footsteps, or the first radio line.
export function preloadDistricts() {
  return (soundtrack ??= fetch(recording)
    .then((response) => {
      if (!response.ok) throw Error('District sounds unavailable')
      return response.arrayBuffer()
    })
    .catch(() => {
      soundtrack = undefined
      return undefined
    }))
}

export function locationAudio(ctx: AudioContext, out: GainNode) {
  let bank: AudioBuffer | undefined
  const score = new CityCues()
  const active = new Set<Playing>()
  const passes = new Map<string, AudioBuffer>()
  function engine(pass: Pass, take: number) {
    const key = pass.kind + take
    let sample = passes.get(key)
    if (!sample) {
      const pcm = renderPass(pass.kind, take)
      sample = ctx.createBuffer(1, pcm.length, sampleRate)
      sample.copyToChannel(pcm, 0)
      passes.set(key, sample)
    }
    return sample
  }
  let last = -Infinity
  let nextAttempt = 0

  async function load() {
    nextAttempt = Infinity
    try {
      const bytes = await preloadDistricts()
      if (bytes) bank = await ctx.decodeAudioData(bytes)
    } catch {
      // Leave the remaining audio channels available if decoding failed.
    } finally {
      soundtrack = undefined
      nextAttempt = ctx.currentTime + 30
    }
  }
  function fade(clip: Playing) {
    active.delete(clip)
    const t = ctx.currentTime
    clip.gain.gain.setTargetAtTime(0, t, 0.035)
    clip.source.stop(t + 0.21)
  }
  function quiet() {
    for (const clip of active) fade(clip)
    last = -Infinity
  }

  function update(t: number, ear: Ear, sim: Activity, ride?: Ride, fleet?: Fleet) {
    if (!bank) {
      if (ctx.currentTime >= nextAttempt) void load()
      return
    }
    if (t - last < 0.075 && t >= last) return
    last = t
    const event = score.update(t, ear, sim, ride, fleet)
    const at = ctx.currentTime
    if (event) {
      const pass = event.flight
      if (pass) {
        const take = event.cue === 'pod' ? 0 : 1
        play(engine(pass, take), Math.max(0, 0.52 - pass.approach * event.rate), 1.48, 1)
      }
      // Mechanical latch beneath the motor, using the original district recordings.
      play(bank, cues[event.cue][0], cues[event.cue][1], pass ? 0.22 : 1)
    }
    function play(samples: AudioBuffer, offset: number, duration: number, volume: number) {
      if (!event) return
      const source = ctx.createBufferSource()
      source.buffer = samples
      source.playbackRate.value = event.rate
      const gain = ctx.createGain()
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.Q.value = 0
      gain.gain.value = 0
      source.connect(filter).connect(gain).connect(out)
      const clip = {
        source,
        gain,
        filter,
        place: event.place,
        level: event.gain * sources[event.place].volume * volume,
      }
      active.add(clip)
      source.onended = () => {
        active.delete(clip)
        source.disconnect()
        filter.disconnect()
        gain.disconnect()
      }
      source.start(at, offset, duration)
    }
    // Distance changes level and clarity, never the left/right balance.
    for (const clip of active) {
      const near = clip.place === 'service' || clip.place === 'flights' ? 1 : proximity(clip.place, ear, t)
      if (!near) {
        fade(clip)
        continue
      }
      clip.gain.gain.setTargetAtTime(
        near ** 0.75 * clip.level,
        at,
        clip.place === 'flights' ? 0.032 : 0.095,
      )
      clip.filter.frequency.setTargetAtTime(1100 + near * 4700, at, 0.18)
    }
  }
  // A short, enveloped slice of the existing water recordings per stroke.
  // Route through the same ambience and master controls as the pool itself.
  function splash(power: number, under: boolean) {
    if (!bank) return
    const [start, span] = cues[power > 0.4 ? 'lapping' : 'ripples']
    const rate = (under ? 0.62 : 0.9) + Math.random() * 0.2,
      length = 0.29 + power * 0.47
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain()
    filter.type = 'lowpass'
    filter.frequency.value = under ? 640 : 4100
    src.buffer = bank
    src.playbackRate.value = rate
    const t = ctx.currentTime
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.25 + power * 0.75, t + 0.045)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(gain).connect(out)
    src.start(t, start + 0.2 + Math.random() * (span - length * rate - 0.4), length * rate)
  }
  function express() {
    if (!bank) return
    const train = ctx.createBufferSource(),
      gain = ctx.createGain()
    const t = ctx.currentTime + 1.54
    const [start, duration] = cues.carriages
    train.buffer = bank
    train.playbackRate.setValueAtTime(0.79, t)
    train.playbackRate.linearRampToValueAtTime(1.15, t + duration)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.65, t + 1.48)
    gain.gain.linearRampToValueAtTime(0, t + duration - 0.06)
    train.connect(gain).connect(out)
    train.onended = () => {
      train.disconnect()
      gain.disconnect()
    }
    train.start(t, start, duration)
    return () => {
      if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(ctx.currentTime)
      else gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.035)
      train.stop(ctx.currentTime + 0.2)
    }
  }
  return { update, quiet, splash, express }
}
