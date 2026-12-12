import type { Walker } from './navigation'

// The gantry has its own elevated walk surface. Leave the planner's street
// grid intact so it never sends a player over the sign to reach a console.
export const railX = 8.84,
  deckZ = -144.5,
  deckY = 8.48,
  approach = deckZ - 1.65
const ease = (s: number) => {
  const t = Math.max(0, Math.min(1, s))
  return t * t * (3 - 2 * t)
}
export class Climb {
  onDeck = false
  moving = false
  private time = 0
  private x = 0
  private z = 0
  private y = 0
  private rail = 0
  reset() {
    this.onDeck = this.moving = false
  }
  // 0 is too far, 1 can climb, 2 can descend, 3 must walk to the nearest end
  prompt(p: Walker) {
    if (this.moving) return 0
    if (this.onDeck) return Math.abs(p.x) > railX - 1.25 ? 2 : 3
    return p.z < deckZ - 0.77 &&
      Math.hypot(Math.abs(p.x) - railX, p.z - approach) < 2.35 &&
      !p.height &&
      Math.abs(p.floor) < 0.85
      ? 1
      : 0
  }
  start(p: Walker) {
    const n = this.prompt(p)
    if (n !== 1 && n !== 2) return false
    this.moving = true
    this.time = 0
    this.rail = p.x < 0 ? -railX : railX
    this.x = p.x
    this.z = p.z
    this.y = p.floor
    p.height = p.velocity = 0
    return true
  }
  tick(
    p: Walker,
    x: number,
    z: number,
    dt: number,
    follow: boolean,
    ground: (x: number, z: number) => number,
  ) {
    if (!this.moving) {
      if (!this.onDeck) return false
      if (follow && this.prompt(p) === 2) this.start(p)
      else {
        p.x = Math.max(-railX, Math.min(railX, follow ? p.x + (p.x < 0 ? -1 : 1) * dt * 6 : x))
        p.z = Math.max(deckZ - 0.36, Math.min(deckZ + 0.36, z))
        return true
      }
    }
    this.time = Math.min(1, this.time + dt / 2.5)
    const u = this.time,
      v = this.onDeck ? 1 - u : u
    p.x = this.x + (this.rail - this.x) * ease(u / 0.14)
    const height = this.onDeck ? ground(this.rail, approach) : this.y
    p.floor = height + (deckY - height) * ease((v - 0.12) / 0.74)
    p.z =
      approach +
      (this.onDeck ? this.z - deckZ : this.z - approach) * (1 - ease(u / 0.12)) +
      (deckZ - approach) * ease((v - 0.86) / 0.14)
    if (u === 1) {
      this.moving = false
      this.onDeck = !this.onDeck
    }
    return true
  }
}
