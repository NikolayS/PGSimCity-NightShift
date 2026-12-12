let ctx: AudioContext, bus: GainNode, noise: AudioBuffer
export let audible = false
export function switchAudio() {
  if (!ctx) {
    ctx = new AudioContext()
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
  audible = !audible
  if (audible) void ctx.resume()
  bus.gain.setTargetAtTime(audible ? 0.72 : 0, ctx.currentTime, 0.03)
  if (audible) chime([330, 495])
}
export function chime(notes: number[]) {
  if (!audible) return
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
  if (!audible) return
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
