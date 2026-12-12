// Short PCM sounds are made once, locally, on the first audio gesture.
// Keep the crack of the sole and the droplets in laptop speaker range.
export type Step = 'street' | 'rung' | 'landing'
export function makeStep(ctx: BaseAudioContext, kind: Step, side: number) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1, Math.ceil(rate * 0.32), rate)
  const wave = clip.getChannelData(0)
  const metal = kind === 'rung'
  const landing = kind === 'landing'
  const tau = Math.PI * 2
  let low = 0,
    mid = 0,
    high = 0,
    phase = 0
  // Filter bands for the heel, wet grit and the scrape of the toe.
  const pole = (hz: number) => 1 - Math.exp((-tau * hz) / rate)
  const a = pole(240),
    b = pole(1450),
    c = pole(5000)
  for (let i = 0; i < wave.length; i++) {
    const t = i / rate
    const noise = Math.random() * 2 - 1
    low += (noise - low) * a
    mid += (noise - mid) * b
    high += (noise - high) * c
    const toe = Math.max(0, t - (side ? 0.073 : 0.06))
    const push = Math.min(1, toe * 120) * Math.exp(-toe * 21)
    const hit = Math.min(1, t * 480) * Math.exp(-t * (landing ? 19 : 30))
    phase += (tau * (88 + side * 12 + 122 * Math.exp(-t * 48))) / rate
    const heel = hit * (0.2 * Math.sin(phase) + 0.085 * Math.sin(phase * 2.03) + low * 0.8)
    const crunch = (mid - low) * (0.85 * hit + 0.23 * push)
    const splash = (high - mid) * (0.32 * hit + 0.22 * push)
    const ring = metal
      ? Math.min(1, t * 600) *
        (0.115 * Math.sin(tau * 738 * t) + 0.054 * Math.sin(tau * 1541 * t)) *
        Math.exp(-t * 18)
      : 0
    wave[i] =
      Math.tanh((heel + crunch + splash + ring) * (landing ? 1.48 : 1)) *
      Math.min(1, (wave.length - i) / 180)
  }
  return clip
}

// Independent sides, sparse impacts on nearby metal and distant continuous rain.
export function rain(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(2, rate * 5, rate)
  for (let ear = 0; ear < 2; ear++) {
    const data = clip.getChannelData(ear)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.087
    for (let k = 0; k < 170; k++) {
      const start = Math.floor(Math.random() * data.length)
      const pitch = 550 + Math.random() * 2300
      const gain = 0.035 + 0.16 * Math.random() ** 3
      for (let i = 0; i < rate * 0.06; i++) {
        const t = i / rate
        const impact = Math.sin(2 * Math.PI * pitch * t * (1 + 8 * t)) * 0.68 + Math.random() - 0.5
        data[(start + i) % data.length] += impact * gain * Math.exp(-t * 94) * Math.min(t * 1100, 1)
      }
    }
  }
  return clip
}
