// Night Express. A 16-bar theme in D minor. All times below are in quarter notes.
const beat = 60 / 72
// Bass, close harmony, right hand. A zero in the melody is a rest.
const bars = [
  [38, [53, 57, 64], [74, 0, 81, 0, 76, 77, 0, 0]],
  [34, [53, 57, 62], [0, 0, 0, 72, 74, 0, 0, 0]],
  [41, [53, 57, 60], [69, 0, 72, 0, 76, 0, 0, 74]],
  [36, [52, 55, 62], [0, 0, 72, 0, 67, 0, 0, 0]],
  [38, [53, 57, 64], [74, 0, 81, 0, 76, 77, 0, 84]],
  [34, [53, 57, 62], [0, 0, 81, 0, 77, 0, 76, 0]],
  [31, [50, 58, 65], [74, 0, 0, 70, 69, 0, 67, 0]],
  [33, [52, 57, 62], [64, 0, 0, 0, 0, 0, 69, 73]],
  [34, [53, 57, 62], [74, 0, 77, 0, 81, 0, 0, 0]],
  [36, [52, 55, 62], [79, 0, 0, 76, 74, 0, 0, 72]],
  [38, [53, 57, 60], [0, 0, 69, 0, 72, 74, 0, 0]],
  [41, [53, 57, 60], [0, 0, 0, 76, 77, 0, 0, 81]],
  [31, [53, 58, 62], [82, 0, 0, 81, 77, 0, 0, 0]],
  [34, [53, 57, 62], [74, 0, 0, 0, 0, 72, 69, 0]],
  [33, [52, 55, 62], [67, 0, 69, 0, 74, 0, 0, 0]],
  [33, [52, 55, 61], [0, 0, 73, 0, 69, 0, 0, 0]],
] as const

const frequency = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12)

// Render a felt key and a struck station bell once. Each partial has its own
// decay. A soft hammer attack leaves the high harmonics audible for a moment.
function keySample(ctx: BaseAudioContext, pitch: number, bell: boolean) {
  const rate = 24000
  const buffer = ctx.createBuffer(1, rate * 5, rate)
  const pcm = buffer.getChannelData(0)
  const partials = bell
    ? [
        [1, 0.75, 1.7],
        [2.01, 0.14, 0.72],
        [3.96, 0.12, 0.24],
        [5.43, 0.08, 0.07],
      ]
    : [
        [1, 0.41, 1.28],
        [0.999, 0.13, 0.68],
        [1.001, 0.09, 0.58],
        [2.0007, 0.22, 0.74],
        [2.005, 0.099, 0.41],
        [3.003, 0.14, 0.57],
        [3.012, 0.041, 0.2],
        [4.008, 0.087, 0.32],
        [5.018, 0.056, 0.15],
        [6.032, 0.032, 0.12],
        [7.062, 0.033, 0.072],
        [9.13, 0.018, 0.035],
        [0.616, 0.057, 0.025],
        [1.047, 0.087, 0.064],
        [2.23, 0.065, 0.029],
        [3.7, 0.046, 0.019],
        [5.57, 0.054, 0.016],
      ]
  for (const [ratio, weight, release] of partials) {
    const omega = (2 * Math.PI * frequency(pitch) * ratio) / rate
    const decay = Math.exp(-1 / (rate * release))
    // The same damped sine, iterated without a transcendental per sample.
    const c = 2 * Math.cos(omega) * decay,
      d = decay * decay
    let prev = 0,
      value = weight * Math.sin(omega)
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] += value
      const next = c * value - d * prev
      prev = value
      value = next
    }
  }
  for (let i = 0; i < pcm.length; i++)
    pcm[i] *= Math.min(1, i / (bell ? 200 : 88), (pcm.length - i) / 10000)
  return buffer
}

export function introScore(ctx: BaseAudioContext, output: AudioNode) {
  const piano = keySample(ctx, 70, false),
    bell = keySample(ctx, 81, true)
  const strings = ctx.createPeriodicWave(
    new Float32Array(9),
    new Float32Array([0, 1, 0.55, 0.31, 0.16, 0.12, 0.09, 0.055, 0.04]),
  )
  const room = ctx.createConvolver()
  // Short mono impulse response. Only the notes excite the room.
  const impulse = ctx.createBuffer(1, Math.round(2.8 * ctx.sampleRate), ctx.sampleRate)
  const tail = impulse.getChannelData(0)
  let seed = 38,
    low = 0
  for (let i = Math.round(ctx.sampleRate * 0.027); i < tail.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    low += 0.28 * (seed / 2147483648 - 1 - low)
    tail[i] = low * (1 - i / tail.length) ** 4
  }
  room.buffer = impulse
  const wet = ctx.createGain()
  wet.gain.value = 0.65
  room.connect(wet).connect(output)
  const voices = new Set<AudioScheduledSourceNode>()
  function play(node: AudioScheduledSourceNode, gain: GainNode, at: number, duration: number) {
    node.connect(gain)
    gain.connect(output)
    gain.connect(room)
    voices.add(node)
    node.onended = () => voices.delete(node)
    node.start(at)
    node.stop(at + duration)
  }
  function strike(pitch: number, at: number, volume: number, ring = false) {
    const src = ctx.createBufferSource()
    src.buffer = ring ? bell : piano
    src.playbackRate.value = 2 ** ((pitch - (ring ? 81 : 70)) / 12)
    const gain = ctx.createGain()
    gain.gain.value = volume
    play(src, gain, at, 5 / src.playbackRate.value)
  }
  function bow(pitch: number, at: number, volume: number, bass = false) {
    const src = ctx.createOscillator()
    if (bass) src.type = 'triangle'
    else src.setPeriodicWave(strings)
    src.frequency.value = frequency(pitch)
    const gain = ctx.createGain(),
      env = gain.gain
    env.setValueAtTime(0, at)
    env.linearRampToValueAtTime(volume, at + (bass ? 0.35 : 1.25))
    env.linearRampToValueAtTime(volume * 0.77, at + beat * 3.55)
    env.linearRampToValueAtTime(0, at + beat * (bass ? 4.28 : 5.15))
    play(src, gain, at, beat * 5.2)
  }
  function bar(index: number, start: number) {
    const i = index % bars.length
    const [bass, chord, melody] = bars[i]
    bow(bass, start, 0.078, true)
    chord.forEach((pitch, j) => bow(pitch, start + j * 0.048, i < 4 ? 0.023 : 0.033))
    strike(bass + 12, start, 0.094)
    strike(chord[1], start + 0.033, 0.065)
    if (i !== 15) {
      const pattern = i < 8 || i >= 14 ? [0, 2, 1] : [0, 2, 1, 2, 0, 1, 2]
      pattern.forEach((j, n) =>
        strike(
          chord[j],
          start + beat * (n + 1) * (pattern.length === 3 ? 1 : 0.5) + 0.036,
          n % 2 ? 0.047 : 0.069,
        ),
      )
    }
    melody.forEach((pitch, n) => {
      if (!pitch) return
      const at = start + (beat * n) / 2 + (n % 2 ? 0.022 : 0)
      strike(pitch, at, n % 2 ? 0.103 : 0.14)
      if ((i % 4 === 0 && n <= 2) || (i === 12 && n === 0)) strike(pitch + 12, at + 0.012, 0.026, true)
    })
  }
  return {
    bar,
    bars: bars.length,
    seconds: 4 * beat,
    stop() {
      for (const voice of voices) voice.stop()
      voices.clear()
      room.disconnect()
      wet.disconnect()
    },
  }
}
