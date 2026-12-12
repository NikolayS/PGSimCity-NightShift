import { CITY, DISTRICT_BOUNDS } from '../upstream/src/world/layout'
import { inStair } from './descent'
import library from './footfalls.json'

export type Bank = keyof typeof library.banks
export type Surface = Exclude<Bank, 'crew' | 'scuff'>
export type Motion = 'walk' | 'run' | 'land' | 'pass'
type Feet = { x: number; z: number; floor: number }

// Use the street shader's world-space centre lines and the existing district
// footprints. Resolve overlapping walkways by height before looking for rain.
export function footing(p: Feet, wetAt: (x: number, z: number) => boolean): Surface {
  const { x, z, floor } = p
  if (inStair(p)) {
    if (x < 65) return 'storage'
    if (x >= 70 && x <= 86) return floor < CITY.osCache.y ? 'lowerStairs' : 'stairs'
    return 'deck'
  }
  if (floor < -5) return 'storage'
  if (floor > 5) return 'ladder'
  if (Math.abs(x) < CITY.pit.x && Math.abs(z) < CITY.pit.z) return 'deck'
  const dx = Math.min(Math.abs(Math.abs(x) - 124), Math.abs(x))
  const dz = Math.min(Math.abs(z + 158), Math.abs(z + 108), Math.abs(z - 124))
  const road = Math.min(dx, dz) <= 5.8
  if ((z < -165 && Math.abs(x) < 56) || (floor > 0.58 && z < -110 && Math.abs(x) <= 124)) return 'tile'
  if (!road) {
    const yard = DISTRICT_BOUNDS.maintenance
    if ((x >= yard.x[0] && x <= yard.x[1] && z >= yard.z[0] && z <= yard.z[1]) || (z > 152 && x < 0))
      return 'grit'
  }
  if (wetAt(x, z)) return 'puddle'
  return road ? 'asphalt' : 'pavers'
}

// Draw without replacement. At a refill, protect the last half of the
// previous bag so the same shoe strike never repeats on the seam.
export class Takes<Key extends string | number> {
  private left: Key[] = []
  private recent: Key[] = []
  constructor(
    private all: readonly Key[],
    private random = Math.random,
  ) {}
  next() {
    if (!this.left.length) this.left = [...this.all]
    const available = this.left.filter((key) => !this.recent.includes(key))
    const pool = available.length ? available : this.left
    const key = pool[Math.floor(this.random() * pool.length)]
    this.left.splice(this.left.indexOf(key), 1)
    this.recent.push(key)
    if (this.recent.length > Math.floor(this.all.length / 2)) this.recent.shift()
    return key
  }
}

export class ShoeLibrary {
  private bags = new Map<Bank, Takes<number>>()
  private right = false
  constructor(private random = Math.random) {}
  contact(bank: Bank, motion: Motion) {
    const [first, count] = library.banks[bank]
    let bag = this.bags.get(bank)
    if (!bag) {
      bag = new Takes(
        Array.from({ length: count }, (_, i) => first + i),
        this.random,
      )
      this.bags.set(bank, bag)
    }
    const index = bag.next()
    const pass = motion === 'pass'
    if (!pass && bank !== 'scuff') this.right = !this.right
    const balance = pass ? 0 : this.right ? 1 : -1
    const speed = { walk: 0.978, run: 1.036, land: 0.855, pass: 1.08 }[motion]
    const weight = { walk: 0.81, run: 0.99, land: 1.1, pass: 0.85 }[motion]
    return {
      offset: index * library.slot,
      duration: library.slot - 0.006,
      rate: speed + balance * 0.018 + (this.random() - 0.5) * 0.094,
      weight: weight * (0.935 + this.random() * 0.13 + balance * 0.037),
    }
  }
}
