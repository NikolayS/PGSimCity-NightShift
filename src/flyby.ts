// The motor gets its pitch from the vehicle, not the listener's head
// angle. A single short mono pass keeps the sound stable on headphones.
export const audibleRadius = 16
export const engines = {
  'SQL request': [146, 3, 4, 1.0],
  Result: [191, 2, 5, 0.9],
  'Buffer request': [103, 4, 6, 1.08],
  'Buffer return': [122, 3, 7, 1.04],
} as const
export type Engine = keyof typeof engines
type Point = { x: number; y: number; z: number }
export type Fleet = {
  count: number
  locations: readonly { label: string; pos: Point; velocity?: Point; pid?: number }[]
}
export type Pass = { kind: Engine; near: number; pitch: number; approach: number }
export function passingFlight(ear: Point, fleet?: Fleet) {
  if (!fleet || ear.y < -5) return
  let best: Pass | undefined
  for (let i = 0; i < fleet.count; i++) {
    const { pos, label, velocity: v, pid } = fleet.locations[i]
    if (!Object.hasOwn(engines, label)) continue
    const x = pos.x - ear.x,
      y = pos.y - ear.y,
      z = pos.z - ear.z
    const distance = x * x + y * y + z * z
    if (distance > 20 * 20) continue
    const speed2 = v ? v.x * v.x + v.y * v.y + v.z * v.z : 0
    // Estimate closest approach from the rendered tangent. Ignore held
    // and receding traffic and leave time for the rising part of the pass.
    if (v && speed2 < 1) continue
    const approach = v ? -(x * v.x + y * v.y + z * v.z) / speed2 : 0.42
    if (approach < 0 || approach > 0.54) continue
    const cross = Math.sqrt(Math.max(0, distance - (v ? speed2 * approach * approach : 0)))
    const near = 1 - cross / audibleRadius
    if (near < 0.09 || near <= (best?.near ?? 0)) continue
    best = { kind: label as Engine, near, approach, pitch: 1 + (((pid ?? 4) % 9) - 4) * 0.018 }
  }
  return best
}
export const sampleRate = 24000
export function renderPass(kind: Engine, take: number) {
  const [motor, fan, coil, body] = engines[kind]
  const pcm = new Float32Array(1.48 * sampleRate)
  const out = kind === 'Result' || kind === 'Buffer return'
  let phase = 0,
    air = 0,
    rumble = 0,
    swish = 0,
    seed = (take + 1) * motor
  const hz = motor * (1 + take * 0.041)
  for (let n = 0; n < pcm.length; n++) {
    const t = n / sampleRate
    const d = t - 0.52
    const velocity = d / Math.sqrt(0.047 + d * d)
    const env = Math.min(1, t / 0.3) ** 2 * Math.min(1, (1.48 - t) / 0.64) ** 2
    const distance = 1 / (1 + d * d * (out ? 13 : 10))
    phase += ((2 * Math.PI * hz) / sampleRate) * (1 - 0.068 * velocity + 0.012 * distance)
    const vibration = 0.39 * Math.sin(phase) + 0.18 * Math.sin(phase * 2 + 0.45)
    const blades = 0.14 * Math.sin(fan * phase + 0.28 * Math.sin(phase)) + 0.092 * Math.sin(phase * coil)
    // Turbulence in the ducts is audible only around closest approach.
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const r = seed / 2147483648 - 1
    rumble += 0.028 * (r - rumble)
    air += 0.132 * (r - air)
    swish += 0.43 * (r - swish)
    const wake = (air - rumble) * 2.6 + 0.39 * (swish - air)
    const glide = out ? 1 - 0.125 * velocity : 1 + 0.072 * velocity
    const whine = Math.sin(phase * (coil + 0.5) * glide) * 0.074
    pcm[n] = env * distance * 0.138 * (body * vibration + blades + whine + distance * wake)
  }
  // A single, much quieter reflection off the conduit wall.
  for (let i = pcm.length - 1; i >= 1392; i--) pcm[i] += pcm[i - 1392] * 0.12
  return pcm
}
