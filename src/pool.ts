import {
  BUFFER_POOL_GATES,
  CITY,
  bufferPoolBottomY,
  bufferPoolOccupancy,
  bufferPoolSurfaceY,
} from '../upstream/src/world/layout'
import type { BufferPool, SimState } from '../upstream/src/core/types'
import type { Walker } from './navigation'
import type { Point } from './shift'

const { halfSpan: edge, accessRun, baseY, grid, pitch } = CITY.buf
const inner = edge - accessRun - 1.5
export const inPool = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) <= edge
export const inBasin = (p: Point & { floor: number }) => p.floor >= baseY - 0.1 && inPool(p.x, p.z)

export const gates = BUFFER_POOL_GATES.map((g) => {
  const vertical = g.side === 'north' || g.side === 'south'
  const sign = g.side === 'north' || g.side === 'west' ? -1 : 1
  const at = (radius: number, side = 0) =>
    vertical ? { x: g.at + side, z: sign * radius } : { x: sign * radius, z: g.at + side }
  return { ...g, vertical, sign, point: at, inside: at(inner), outside: at(edge + 4) }
})
export const poolStart = {
  ...gates.find((g) => g.side === 'north')!.point(CITY.deck.d / 2 - 1),
  floor: CITY.deck.top,
  yaw: Math.PI,
  pitch: -0.055,
}

// Keep normal mission routes dry. From the basin, line up with a real ramp
// before climbing it. Clear the four deck piers before crossing the pool.
export function swimExit(p: Point, limit: number) {
  let gate = gates[0],
    best = Infinity
  for (const g of gates) {
    const d = Math.hypot(g.inside.x - p.x, g.inside.z - p.z)
    if (d < best) {
      best = d
      gate = g
    }
  }
  const path: Point[] = [{ x: p.x, z: p.z }]
  function line(end: Point) {
    const start = path[path.length - 1],
      dx = end.x - start.x,
      dz = end.z - start.z
    const length = Math.hypot(dx, dz)
    if (length < 0.001) return
    const count = Math.ceil(length)
    for (let i = 1; i <= count && path.length < limit; i++)
      path.push({ x: start.x + (dx * i) / count, z: start.z + (dz * i) / count })
  }
  const aligned = Math.abs((gate.vertical ? p.x : p.z) - gate.at) < gate.width / 2 - 0.85
  const along = (gate.vertical ? p.z : p.x) * gate.sign
  if (!aligned || along < inner - 0.1) {
    const safeZ = Math.sign(p.z) * Math.min(Math.abs(p.z), inner)
    if (Math.abs(p.z) > inner + 0.05) line({ x: p.x, z: safeZ })
    if (!gate.vertical && along > inner + 0.05) line({ x: gate.sign * inner, z: safeZ })
    line(gate.inside)
  }
  line(gate.outside)
  return { path, exit: gate.outside }
}

type Sample = Pick<BufferPool, 'sampleFrames' | 'usedCount'>
export type Splash = (x: number, z: number, strength: number, under: boolean) => void
export class Swim {
  wet = false
  submerged = false
  depth = 0
  shallow = false
  eye = 1.7
  private vx = 0
  private vz = 0
  private stroke = 0
  private immersion = 0
  reset() {
    this.wet = this.submerged = false
    this.vx = this.vz = this.stroke = this.immersion = 0
    this.eye = 1.7
    this.shallow = false
    this.depth = 0
  }
  // Input is the requested step in world coordinates. Drag applies only
  // in water. The existing collision solver still resolves the final step.
  glide(p: Walker, x: number, z: number, dt: number, guide: boolean) {
    const k = 1 - Math.exp(-dt * (guide ? 21 : 7))
    this.vx += ((x - p.x) / dt - this.vx) * k
    this.vz += ((z - p.z) / dt - this.vz) * k
    return { x: p.x + this.vx * dt, z: p.z + this.vz * dt }
  }
  step(
    p: Walker,
    x: number,
    z: number,
    dt: number,
    buffers: Sample,
    dive: boolean,
    rise: boolean,
    splash: Splash,
  ) {
    const level = bufferPoolSurfaceY(buffers)
    const feet = p.floor + p.height
    // Slide along a ramp's raised side instead of stepping through it.
    let bed = bufferPoolBottomY(x, z)
    if (bed > feet + 0.82) {
      if (bufferPoolBottomY(p.x, z) <= feet + 0.82) x = p.x
      else if (bufferPoolBottomY(x, p.z) <= feet + 0.82) z = p.z
      else {
        x = p.x
        z = p.z
      }
      bed = bufferPoolBottomY(x, z)
    }
    const distance = Math.hypot(x - p.x, z - p.z)
    const wet = level - bed > 0.18 && feet <= level + 0.02
    p.x = x
    p.z = z
    if (wet !== this.wet) {
      splash(x, z, Math.min(1, 0.55 + Math.abs(p.velocity) * 0.04), false)
      this.reset()
      this.wet = wet
    }
    if (!wet) {
      // Track the sloping floor, preserving a jump or a drop off its side.
      p.velocity -= 22 * dt
      p.height = Math.max(0, (p.height > 0 || feet - bed > 0.82 ? feet - bed : 0) + p.velocity * dt)
      p.floor = bed
      if (!p.height) p.velocity = 0
      return
    }
    this.shallow = level - bed < 0.38
    const duck = dive && !rise
    // Fold into a swimming posture to go under even when the sample
    // is only a third occupied. Never push feet through the basin floor.
    this.immersion += (Number(duck) - this.immersion) * (1 - Math.exp(-dt * (rise ? 9 : 4.5)))
    this.eye = 1.7 - this.immersion * (1.7 - Math.min(0.55, Math.max(0.24, (level - bed) * 0.5)))
    const target = Math.max(bed, level - 1.48 - this.immersion * 4)
    const rate = rise ? 5.5 : duck ? 3.4 : 2.25
    p.floor = Math.max(bed, feet + Math.max(-dt * 4.6, Math.min(dt * rate, target - feet)))
    p.height = p.velocity = 0
    this.depth = Math.max(0, level - p.floor - this.eye)
    const under = this.depth > 0
    this.stroke += distance
    if (under !== this.submerged || this.stroke >= 4.8) {
      splash(x, z, under !== this.submerged ? 0.48 : 0.2, under)
      this.stroke = 0
    }
    this.submerged = under
  }
}

const column = (n: number) => Math.max(0, Math.min(grid - 1, Math.round(n / pitch + (grid - 1) / 2)))
export function poolReading(x: number, z: number, sim: Pick<SimState, 'tables' | 'buffers'>) {
  const b = sim.buffers,
    tile = column(z) * grid + column(x)
  const pct = Math.round(bufferPoolOccupancy(b) * 100)
  const title = 'Buffer Pool · ' + pct + '% of sample in use'
  if (tile >= b.sampleFrames)
    return { title, detail: 'Outside sample · ' + b.usedCount + ' / ' + b.sampleFrames + ' frames used' }
  const frame = 'Frame ' + tile + ' · '
  if (!b.valid[tile]) return { title, detail: frame + 'Free' }
  const state = b.dirty[tile] ? 'Dirty' : 'Clean'
  const name = sim.tables[b.rel[tile]]?.def.name
  const block = name ? name + ' #' + b.blk[tile] + ' · ' : ''
  return {
    title,
    detail:
      frame + state + (b.pinned[tile] ? ' · Pinned' : '') + ' · ' + block + 'usage_count ' + b.usage[tile],
  }
}

// A dive log follows the active part of PGSimCity's representative grid.
// A pin can coexist with either page state. It never counts as its own class.
const observations = [
  ['free', 'No valid page occupies this frame.'],
  ['clean', 'No write is needed to discard this page.'],
  ['dirty', 'This page must be written before eviction.'],
] as const
const pageClass = (b: BufferPool, i: number) => (!b.valid[i] ? 0 : b.dirty[i] ? 2 : 1)
export class DiveLog {
  seen = 0
  note = ''
  until = 0
  read(x: number, z: number, yaw: number, under: boolean, b: BufferPool, now: number) {
    const tile = column(z) * grid + column(x)
    let found = false
    if (under && tile < b.sampleFrames) {
      const kind = pageClass(b, tile)
      const mask = 1 << kind
      if (!(this.seen & mask)) {
        this.seen |= mask
        this.note = observations[kind][1]
        found = true
        this.until = now + 2.6
      }
    }
    const count = (this.seen & 1) + ((this.seen >> 1) & 1) + ((this.seen >> 2) & 1)
    const title = count === 3 ? '✓ Dive log complete' : 'Dive log · ' + count + '/3'
    if (under && now < this.until) return { title, detail: this.note, found }
    if (tile < b.sampleFrames && b.valid[tile] && b.pinned[tile])
      return { title, detail: 'Pinned · This frame cannot be recycled yet.', found }
    if (count === 3)
      return { title, detail: 'Free, clean and dirty frames logged. Pins prevent reuse.', found }
    let best = Infinity,
      angle = 0,
      kind = -1
    for (let i = 0; i < b.sampleFrames; i++) {
      const c = pageClass(b, i)
      if (this.seen & (1 << c)) continue
      const tx = ((i % grid) - (grid - 1) / 2) * pitch,
        tz = (Math.floor(i / grid) - (grid - 1) / 2) * pitch
      // Keep the goal away from entry ramps and the sloping walls.
      if (Math.max(Math.abs(tx), Math.abs(tz)) > inner) continue
      const dx = tx - x,
        dz = tz - z
      const d2 = dx * dx + dz * dz
      if (d2 < best) {
        best = d2
        angle = Math.atan2(dx, -dz) + yaw
        kind = c
      }
    }
    if (kind < 0) return { title, detail: 'Waiting for a new page state in the sample.', found }
    const dir = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][((Math.round((angle * 4) / Math.PI) % 8) + 8) % 8]
    const target = observations[kind][0] + ' frame'
    const detail =
      best < 2.1 && !under
        ? 'Dive here to log a ' + target
        : dir + ' ' + Math.ceil(Math.sqrt(best)) + ' m · ' + target + (under ? '' : ' · Dive to log')
    return { title, detail, found }
  }
}
