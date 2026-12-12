import { Box3, MathUtils, Ray, Vector3, type Camera } from 'three'
import type { Point } from './shift'

type Eye = Point & { floor: number; yaw: number; pitch: number }
type Aim =
  | { kind: 'station' }
  | { kind: 'talk' }
  | { kind: 'walk'; x: number; z: number }
  | { kind: 'look'; yaw: number; pitch: number }

// Hit test only the people and objects that can take input. The rest of the
// city stays instanced, with movement checked by the normal collision world.
export function streetAim(
  camera: Camera,
  u: number,
  v: number,
  player: Eye,
  actor: Point | undefined,
  station: Point | undefined,
  gate: boolean,
): Aim {
  const ray = new Ray(
    camera.position.clone(),
    new Vector3(u, v, 0.5).unproject(camera).sub(camera.position).normalize(),
  )
  function hits(p: Point, r: number, h: number) {
    const y = p.y ?? 0
    return ray.intersectBox(
      new Box3(new Vector3(p.x - r, y, p.z - r), new Vector3(p.x + r, y + h, p.z + r)),
      new Vector3(),
    )
  }
  const person = actor && hits(actor, 0.48, 2.25)
  const monitor = station && hits(station, gate ? 1.45 : 1.03, gate ? 3.3 : 2.92)
  if (person && (!monitor || person.distanceTo(ray.origin) < monitor.distanceTo(ray.origin)))
    return { kind: 'talk' }
  if (monitor) return { kind: 'station' }
  const d = ray.direction
  if (d.y < -0.025 && camera.position.y > player.floor) {
    // A single step command has bounded reach. Route following handles long
    // trips, obstacles, the pool, and changes in elevation.
    const t = Math.min(24, (player.floor - camera.position.y) / d.y)
    return { kind: 'walk', x: ray.origin.x + d.x * t, z: ray.origin.z + d.z * t }
  }
  return { kind: 'look', yaw: Math.atan2(-d.x, -d.z), pitch: MathUtils.clamp(Math.asin(d.y), -1.27, 1.36) }
}

export class Trip {
  route = false
  goal?: Extract<Aim, { kind: 'walk' | 'look' }>
  private blocked = 0
  stop() {
    this.route = false
    this.goal = undefined
    this.blocked = 0
  }
  get walking() {
    return this.route || this.goal?.kind === 'walk'
  }
  toggle() {
    const start = !this.walking
    this.stop()
    this.route = start
  }
  step(p: Eye, dt: number, pace: number) {
    const goal = this.goal
    if (!goal) return
    if (goal.kind === 'look') {
      const dx = goal.yaw - p.yaw
      const yaw = Math.atan2(Math.sin(dx), Math.cos(dx))
      const pitch = goal.pitch - p.pitch
      const f = 1 - Math.exp(-14 * dt)
      p.yaw += yaw * f
      p.pitch += pitch * f
      if (Math.abs(yaw) + Math.abs(pitch) < 0.002) this.stop()
      return
    }
    const distance = Math.hypot(goal.x - p.x, goal.z - p.z)
    if (distance <= 0.08) {
      this.stop()
      return
    }
    const f = Math.min(1, (pace * dt) / distance)
    return { x: p.x + (goal.x - p.x) * f, z: p.z + (goal.z - p.z) * f }
  }
  moved(x: number, z: number, p: Point, dt: number) {
    const goal = this.goal
    if (goal?.kind !== 'walk') return
    const before = Math.hypot(goal.x - x, goal.z - z)
    const after = Math.hypot(goal.x - p.x, goal.z - p.z)
    this.blocked = before - after < dt * 0.25 ? this.blocked + dt : 0
    if (this.blocked > 0.18 || after < 0.08) this.stop()
  }
}
