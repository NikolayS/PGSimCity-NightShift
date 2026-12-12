/// <reference types="vite/client" />
import steps from './steps.mp3?inline'

// Six real shoe sounds, 400 ms per slot. See the CC0 credit in NOTICE.txt.
// The small bank ships in the game bundle so the first stride needs no network.
export type Step = 'street' | 'rung' | 'landing'
export function shoes(ctx: AudioContext) {
  let bank: AudioBuffer | undefined
  const data = atob(steps.slice(steps.indexOf(',') + 1))
  const bytes = Uint8Array.from(data, (c) => c.charCodeAt(0))
  void ctx
    .decodeAudioData(bytes.buffer)
    .then((buffer) => {
      bank = buffer
    })
    .catch(() => {})
  let last = -1
  return (out: GainNode, kind: Step, volume = 1) => {
    if (!bank) return
    const src = ctx.createBufferSource(),
      gain = ctx.createGain()
    const n = kind === 'rung' ? 2 : 4
    const first = kind === 'rung' ? 0 : 2
    let slot = first + Math.floor(Math.random() * n)
    if (slot === last) slot = first + ((slot - first + 1) % n)
    last = slot
    src.buffer = bank
    src.playbackRate.value = (kind === 'landing' ? 0.86 : 0.96) + Math.random() * 0.07
    gain.gain.value = volume * (kind === 'landing' ? 1.12 : 1)
    src.connect(gain).connect(out)
    src.start(0, 0.4 * slot, 0.395)
  }
}

// A quiet, centred patter with gaps. Fade both ends of every drop.
export function rain(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1, rate * 8, rate)
  const data = clip.getChannelData(0)
  for (let k = 0; k < 490; k++) {
    const start = Math.floor(Math.random() * data.length)
    const gain = 0.013 + 0.054 * Math.random() ** 3
    const length = rate * (0.035 + 0.078 * Math.random())
    for (let i = 0; i < length; i++) {
      const envelope = Math.sin((Math.PI * i) / length) ** 2
      data[(start + i) % data.length] += (Math.random() - 0.5) * gain * envelope
    }
  }
  return clip
}
