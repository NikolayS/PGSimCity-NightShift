// Street contacts use the body centre, independent of animation, shadows,
// camera culling and which way a character is facing.
type Position = { x: number; y: number; z: number }
export const playerRadius = 0.35
export const separation = playerRadius + 0.4
const height = 1.86

// Sweep the player's feet against an upright body. Project only the rest
// of the step onto the tangent, so a glance slides past a shoulder and a
// head-on approach stops. Never climb a moving character as a stair.
export function slidePast(from: Position, to: Position, person: Position) {
  if (from.y >= person.y + height || from.y + 1.8 <= person.y) return false
  const x = from.x - person.x,
    z = from.z - person.z
  const dx = to.x - from.x,
    dz = to.z - from.z
  if (Math.abs(x) > separation + Math.abs(dx) || Math.abs(z) > separation + Math.abs(dz)) return false
  const c = x * x + z * z - separation * separation
  const b = dx * x + dz * z
  if (c < -1e-7) {
    // Old checkpoints can be inside a newly solid crew member. Permit
    // a step out and separate even if the player is completely still.
    const d = Math.hypot(x, z)
    const nx = d ? x / d : 1,
      nz = d ? z / d : 0
    const push = separation - d - (dx * nx + dz * nz)
    if (push <= 0) return false
    to.x += nx * push
    to.z += nz * push
    return true
  }
  if (b >= 0) return false
  const a = dx * dx + dz * dz
  const disc = b * b - a * Math.max(0, c)
  if (disc <= 0) return false
  const t = Math.max(0, (-b - Math.sqrt(disc)) / a)
  if (t >= 1) return false
  const nx = (x + t * dx) / separation,
    nz = (z + t * dz) / separation
  const inward = (1 - t) * (dx * nx + dz * nz)
  to.x -= inward * nx
  to.z -= inward * nz
  return true
}

// A patrol that is about to hit the player waits. Always allow it to walk
// away, including after a checkpoint restore or a return to the street.
export function shouldYield(eye: Position, current: Position, x: number, z: number) {
  if (eye.y - 1.7 >= current.y + height || eye.y + 0.1 <= current.y) return false
  const dx = x - eye.x,
    dz = z - eye.z
  const next = dx * dx + dz * dz
  return next < 1.08 * 1.08 && next < (current.x - eye.x) ** 2 + (current.z - eye.z) ** 2
}
