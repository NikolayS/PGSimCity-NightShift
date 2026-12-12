import { inPool } from './pool'
import { ANCHOR, BUFFER_POOL_GATES, CITY, DISTRICT_BOUNDS } from '../upstream/src/world/layout'

// These are labels for existing paint in the night pavement shader. They
// never become navigation edges: the original collision world owns the route.
export const streets = [
  { name: 'Arrivals Ave', axis: 'z', at: 0, from: -292, to: -158 },
  { name: 'Backend Row', axis: 'x', at: -158, from: -124, to: 124 },
  { name: 'Query Lane', axis: 'x', at: -108, from: -124, to: 124 },
  { name: 'Vacuum Way', axis: 'z', at: -124, from: -158, to: 124 },
  { name: 'WAL Boulevard', axis: 'z', at: 124, from: -158, to: 124 },
  { name: 'Replica Drive', axis: 'x', at: 124, from: -124, to: 124 },
] as const

export function streetAt(x: number, z: number) {
  // The named truss bridges and their off-centre landings belong to PGSimCity.
  for (const gate of BUFFER_POOL_GATES) {
    const vertical = gate.side === 'north' || gate.side === 'south'
    const along = (vertical ? z : x) * (gate.side === 'north' || gate.side === 'west' ? -1 : 1)
    if (
      along > (vertical ? CITY.deck.d : CITY.deck.w) / 2 &&
      along <= (vertical ? CITY.pit.z : CITY.pit.x) &&
      Math.abs((vertical ? x : z) - gate.at) < gate.width / 2
    )
      return gate.side[0].toUpperCase() + gate.side.slice(1) + ' Causeway'
  }
  if (inPool(x, z)) return 'Buffer Pool'
  if (Math.abs(x) < CITY.deck.w / 2 && Math.abs(z) < CITY.deck.d / 2) return 'Shared Memory'
  let nearest: string = '',
    distance = 8
  for (const s of streets) {
    const across = s.axis === 'x' ? z : x
    const along = s.axis === 'x' ? x : z
    const near = Math.abs(across - s.at)
    if (near < distance && along >= s.from - 6 && along <= s.to + (s.axis === 'z' && s.at === 0 ? 0 : 6)) {
      distance = near
      nearest = s.name
    }
  }
  if (nearest) return nearest
  if (Math.abs(x) < 115 && z >= -158 && z <= CITY.backend.z - 5) return 'Backend Row'
  if (Math.hypot(x - ANCHOR.standbyBRecv[0], z - ANCHOR.standbyBRecv[2]) < 48) return 'Standby B'
  if (Math.hypot(x - ANCHOR.archiveStore[0], z - ANCHOR.archiveStore[2]) < 31) return 'Archive Store'
  for (const key of ['maintenance', 'wal', 'replication'] as const) {
    const b = DISTRICT_BOUNDS[key]
    if (x >= b.x[0] && x <= b.x[1] && z >= b.z[0] && z <= b.z[1])
      return { maintenance: 'Maintenance Yard', wal: 'WAL District', replication: 'Standby A' }[key]
  }
  return ''
}

// Use the existing lamp columns. The standalone plates stand at the
// kerb, outside the landing and the original model's console footprints.
export const posts: {
  x: number
  z: number
  east?: number
  north?: number
  pole?: boolean
  floor?: number
}[] = [
  { x: 3, z: -164, east: 1, north: 0 },
  { x: -111, z: -152, east: 1, north: 3 },
  { x: 117, z: -152, east: 1, north: 4 },
  { x: -54, z: -164, east: 1 },
  { x: 60, z: -164, east: 1 },
  { x: -130, z: -114, east: 2, north: 3, pole: true },
  { x: 130, z: -114, east: 2, north: 4, pole: true },
  { x: -7, z: -114, east: 2, pole: true, floor: 0.765 },
  { x: -130, z: 7, north: 3 },
  { x: 130, z: 7, north: 4 },
  { x: -130, z: 79, north: 3 },
  { x: 130, z: 79, north: 4 },
  { x: -110, z: 118, east: 5, north: 3 },
  { x: 99, z: 118, east: 5 },
  { x: 130, z: 130, east: 5, north: 4, pole: true },
  { x: 4, z: 130, east: 5 },
]

// Labels stay on the map margins. The short leader lines point to the
// actual street coordinates, so they do not replace the route or hide the goal.
export function streetLabels(m: CanvasRenderingContext2D, current: string) {
  const view = m.getTransform(),
    ratio = m.canvas.width / 372
  m.save()
  m.setTransform(ratio, 0, 0, ratio, 0, 0)
  m.font = '800 13.5px "Barlow Condensed",sans-serif'
  m.textBaseline = 'middle'
  m.textAlign = 'center'
  const slots = [
    [0, -235, 270, 78],
    [-78, -158, 70, 98],
    [79, -108, 290, 126],
    [-124, 2, 60, 181],
    [124, 61, 300, 210],
    [-75, 124, 85, 274],
  ]
  for (const [i, s] of streets.entries()) {
    const [x, z, tx, ty] = slots[i]
    const px = (view.a * x + view.e) / ratio,
      py = (view.d * z + view.f) / ratio
    const name = s.name
    const size = m.measureText(name).width + 16
    const active = name === current
    m.strokeStyle = active ? '#affff2' : '#76c2ce'
    m.lineWidth = 1.15
    m.beginPath()
    m.moveTo(px, py)
    m.lineTo(px + (tx - px) * 0.45, ty)
    m.lineTo(tx, ty)
    m.stroke()
    m.beginPath()
    m.arc(px, py, 2.4, 0, Math.PI * 2)
    m.fillStyle = '#b1f3ee'
    m.fill()
    m.fillStyle = active ? '#a6f9f4' : '#042837'
    m.beginPath()
    m.roundRect(tx - size / 2, ty - 10, size, 20, 3)
    m.fill()
    m.stroke()
    m.fillStyle = active ? '#03131d' : '#ddfafa'
    m.fillText(name, tx, ty)
  }
  m.restore()
}
