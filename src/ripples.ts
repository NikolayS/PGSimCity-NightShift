import * as T from 'three'

// A periodic slope field, made once. Integer wave numbers and filtered mips
// keep the fine glints from sparkling at the far wall or crawling on a phone.
export function waveField() {
  const n = 256,
    data = new Uint8Array(n * n * 4)
  const c = new Float32Array(n)
  for (let k = 0; k < n; k++) c[k] = Math.cos((2 * Math.PI * k) / n)
  const waves = Array.from({ length: 32 }, (_, i) => {
    const a = i * 2.39996,
      k = 4 + ((i * 37) % 27)
    const dx = Math.round(k * Math.cos(a)),
      dz = Math.round(k * Math.sin(a))
    return { dx, dz, w: 0.114 / Math.hypot(dx, dz), phase: ((i + 5) ** 3 * 117) & 255 }
  })
  const encode = (v: number) => Math.round(255 * Math.min(1, Math.max(0, 0.5 + v)))
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      let u = 0,
        v = 0,
        curvature = 0
      for (const wave of waves) {
        const { dx, dz, w, phase } = wave
        const p = (dx * x + dz * z + phase) & 255
        u += dx * w * c[p]
        v += dz * w * c[p]
        curvature += c[(p + 64) & 255]
      }
      const idx = (z * n + x) * 4
      data[idx] = encode(u * 0.72)
      data[idx + 1] = encode(v * 0.72)
      data[idx + 2] = encode(curvature * 0.052)
      data[idx + 3] = 255
    }
  const field = new T.DataTexture(data, n, n)
  field.wrapS = field.wrapT = T.RepeatWrapping
  field.generateMipmaps = true
  field.minFilter = T.LinearMipmapLinearFilter
  field.magFilter = T.LinearFilter
  field.needsUpdate = true
  return field
}

export function waterBudget(width: number, height: number, level: string) {
  const limit = level === 'ultra' ? 830000 : 260000
  const s = Math.min(level === 'ultra' ? 0.8 : 0.5, Math.sqrt(limit / (width * height)))
  return [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))]
}

// Use continuous travel at the surface, not the direction of the camera.
// A cut, a teleport or a dive must not throw a wake across the pool.
export class Wake {
  readonly motion = new T.Vector2()
  private prev = new T.Vector2()
  private last = -Infinity
  sample(p: T.Vector3, y: number, t: number, still: boolean) {
    const dt = t - this.last
    if (dt === 0) return
    const dx = p.x - this.prev.x,
      dz = p.z - this.prev.y
    const speed = Math.hypot(dx, dz) / dt
    if (still || dt <= 0 || dt > 0.23 || speed > 10 || Math.abs(p.y - y) > 0.65) {
      this.motion.set(0, 0)
    } else {
      const a = 1 - Math.exp(-dt * 6)
      this.motion.x += (dx / dt - this.motion.x) * a
      this.motion.y += (dz / dt - this.motion.y) * a
    }
    this.prev.set(p.x, p.z)
    this.last = t
  }
}
