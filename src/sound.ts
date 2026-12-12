let ctx: AudioContext, bus: GainNode, noise: AudioBuffer
export let audible = true
export function wakeAudio() {
  if (!audible || typeof AudioContext === 'undefined') return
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
  bus.gain.value = 0.68
  if (ctx.state === 'suspended') void ctx.resume()
}
export function switchAudio() {
  audible = !audible
  if (audible) wakeAudio()
  else stopVoice()
  if (!ctx) return
  bus.gain.setTargetAtTime(audible ? 0.72 : 0, ctx.currentTime, 0.03)
  if (audible) chime([330, 495])
}
export function chime(notes: number[]) {
  if (!audible || !ctx) return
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
  if (!audible || !ctx) return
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

export function stopVoice() {
  window.speechSynthesis?.cancel()
}
export function voice(line: string, who: number) {
  stopVoice()
  if (!audible || !window.speechSynthesis) return
  const v = new SpeechSynthesisUtterance(
    line
      .replace(/PG18/g, 'Postgres eighteen')
      .replace(/WAL/g, 'wall')
      .replace(/pg_repack/g, 'P G repack')
      .replace(/pg_resetwal/g, 'P G reset wall')
      .replace(/LWLock/g, 'lightweight lock')
      .replace(/CTID/g, 'C T I D'),
  )
  const voices = speechSynthesis
    .getVoices()
    .filter((v) => v.lang.startsWith('en'))
    .sort((a, b) => Number(b.localService) - Number(a.localService))
  if (voices.length) v.voice = voices[who % voices.length]
  v.lang = v.voice?.lang ?? 'en-US'
  v.pitch = [1.08, 0.85, 0.98, 1.12, 0.91, 1.03, 0.88][who % 7]
  v.rate = 0.97
  speechSynthesis.speak(v)
}
export function trailerAudio(playing: boolean) {
  if (ctx) bus.gain.setTargetAtTime(playing || !audible ? 0 : 0.68, ctx.currentTime, 0.025)
}
