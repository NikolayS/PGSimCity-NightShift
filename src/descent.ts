import { CITY, TABLES, tableX } from '../upstream/src/world/layout'
import type { Point } from './shift'

type Foot = Point & { floor: number }
export const bottom = CITY.storage.y
export const topDock = { x: 40, z: -108, y: 0 }
export const lowerDock = { x: 39, z: -83, y: bottom }
export const shaft = { x: 39.65, z: -87, y: 1.18 }
export const streetEnd = { x: 89, z: -106, y: 0.02 }
export const hallEnd = { x: 38, z: -92, y: bottom }
export const rise = (streetEnd.y - bottom) / 7

// Mirror access.ts's actual walking planes. The same x/z belongs to four
// different treads, so a flat shortest-path search cannot turn on a landing.
const steps = [{ ...streetEnd }]
function line(x: number, z: number, y: number) {
  const a = steps[steps.length - 1]
  const n = Math.max(Math.abs(a.x - x), Math.abs(a.z - z))
  for (let i = 1; i <= n; i++) {
    const f = i / n
    steps.push({ x: a.x + (x - a.x) * f, z: a.z + (z - a.z) * f, y: a.y + (y - a.y) * f })
  }
}
line(89, -92, streetEnd.y)
for (let i = 0; i < 7; i++) {
  const west = i % 2 === 0
  const z = west ? -92 : -88
  const y = streetEnd.y - i * rise
  line(west ? 89 : 67, z, y)
  line(west ? 86 : 70, z, y)
  line(west ? 70 : 86, z, y - rise)
  line(west ? 67 : 89, z, y - rise)
}
// The relation plinth stands 1.1 m above the bottom apron. Cross on
// stepped plates on the north side, clear of the warehouse and fingerpost.
line(63, -92, bottom)
line(41, -92, bottom)
line(hallEnd.x, hallEnd.z, bottom)
for (const s of steps) if (s.x >= 41 && s.x <= 63) s.y += 1.1

export function inStair(p: Foot) {
  if (p.x < 38.6 || p.x > 91.6 || p.z < -105.5 || p.z > -85.6 || p.floor > 0.4) return false
  if (p.z < -94.35) return p.x >= 86.4 && p.floor > -1
  if (p.x < 65) return p.z <= -89.4 && p.floor < bottom + 1.5
  return p.floor > bottom + 0.1 || p.x <= 70 || (p.x <= 71 && p.z <= -89.4)
}

export function stairPath(p: Foot, down: boolean, limit: number) {
  let nearest = 0,
    best = Infinity
  for (const [i, a] of steps.entries()) {
    const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2 + 2 * (a.y - p.floor) ** 2
    if (d < best) {
      best = d
      nearest = i
    }
  }
  return down
    ? steps.slice(nearest, nearest + limit)
    : steps.slice(Math.max(0, nearest - limit + 1), nearest + 1).reverse()
}

export function dockAt(p: Foot) {
  for (const dock of [topDock, lowerDock]) {
    if (
      Math.abs(p.floor - dock.y) < 0.6 &&
      Math.hypot(p.x - dock.x, p.z - dock.z) < 2.7 &&
      (dock === topDock ? p.z <= -106 : p.z > -85.3 && p.x <= 40.7 && p.x >= 37.5)
    )
      return dock
  }
}

// The cab passes through a narrow clear shaft between the I/O lane and
// the warehouse. The gangway rises over the existing rim barrier.
export class ServiceLift {
  moving = false
  up = false
  y = shaft.y
  private time = 0
  private entry = { x: 0, z: 0 }
  reset() {
    this.moving = false
    this.y = shaft.y
  }
  start(p: Foot & { height: number; velocity: number }) {
    const dock = dockAt(p)
    if (!dock || this.moving || p.height) return false
    this.up = dock === lowerDock
    this.time = 0
    this.entry = { x: p.x, z: p.z }
    this.moving = true
    this.y = this.up ? bottom : shaft.y
    p.velocity = 0
    return true
  }
  tick(p: Foot & { yaw: number; pitch: number }, dt: number) {
    if (!this.moving) return false
    const ease = (t: number) => {
      t = Math.max(0, Math.min(1, t))
      return t * t * (3 - 2 * t)
    }
    this.time += dt
    const t = this.up ? 7.2 - this.time : this.time
    const align = ease(t / 0.45),
      approach = ease((t - 0.45) / 2.15),
      ride = ease((t - 2.6) / 3.6),
      exit = ease(t - 6.2)
    const surface = this.up ? topDock : this.entry,
      base = this.up ? this.entry : lowerDock
    p.x = surface.x + (shaft.x - surface.x) * align + (base.x - shaft.x) * exit
    p.z =
      surface.z +
      (topDock.z - surface.z) * align +
      (shaft.z - topDock.z) * approach +
      (base.z - shaft.z) * exit
    this.y = shaft.y + (bottom - shaft.y) * ride
    p.floor = this.y - shaft.y * (1 - ease((p.z + 107) / 3))
    // Face into the pit on both journeys, turning towards the exit near the top.
    const yaw = Math.PI * (this.up ? ease((t - 2.45) / 1.7) : 1)
    p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, dt * 6)
    p.pitch += ((this.up ? 0.11 : -0.17) - p.pitch) * dt * 4
    if (this.time >= 7.2) this.moving = false
    return true
  }
}

// These are PGSimCity registry components. Their simulation is distinct
// from the frozen evidence at the quest console.
export function storageReading(p: Foot) {
  if (p.floor > CITY.osCache.y - 1) return 'os.cache'
  if (p.floor > CITY.storage.warehouseTop - 1) return 'storage.durability'
  if (p.z < -90 && Math.abs(p.x) < 67) return 'disk.array'
  if (p.z < -18) {
    let nearest = 0
    for (let i = 1; i < TABLES.length; i++)
      if (Math.abs(tableX(i) - p.x) < Math.abs(tableX(nearest) - p.x)) nearest = i
    return 'storage.table.' + TABLES[nearest].id
  }
  if (Math.hypot(p.x - 26, p.z - 84) < 18) return 'storage.toast'
  return 'storage.datadir'
}
