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
      const source = ctx.createBufferSource()
      source.buffer = bank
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
        level: event.gain * sources[event.place].volume,
      }
      active.add(clip)
      source.onended = () => {
        active.delete(clip)
        source.disconnect()
        filter.disconnect()
        gain.disconnect()
      }
      source.start(at, ...(cues[event.cue] as [number, number]))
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
  return { update, quiet }
}
