import { ANCHOR, CITY } from '../upstream/src/world/layout'
import cues from './cues.json'
import { carriageX, railZ, trainPhase } from './rail'
import { Takes } from './footing'
import { sites, storageSite } from './shift'

export type Ear = { x: number; y: number; z: number }
export type Activity = {
  stats: { commits: number; blksRead?: number }
  wal: { archived: number }
  autovac: { workers: { active: boolean }[] }
}
export type Ride = 'rise' | 'lower'
export type Fleet = { count: number; locations: readonly { label: string; pos: Ear }[] }
type Cue = keyof typeof cues
type Anchor = readonly [number, number, number]
type Trigger = 'commit' | 'archive' | 'vacuum' | 'train' | 'station' | 'read' | 'pod' | 'ride'
type Source = {
  at: readonly Anchor[]
  radius: number
  clips: readonly Cue[]
  volume: number
  gap: number
  trigger?: Trigger
}
const consoleAt = (n: number): Anchor => [sites[n].x, (sites[n].y ?? 0) + 1.4, sites[n].z]
const { backend, deck } = CITY

// Each group shares one cooldown, even when running across adjacent storefronts.
// The location determines what can be heard. There is deliberately no city-wide bed.
export const sources = {
  rail: {
    at: [],
    radius: 58,
    clips: ['carriages', 'wheels', 'viaduct'],
    volume: 0.82,
    gap: 8,
    trigger: 'train',
  },
  platform: {
    at: [[-9, 2, -177], [9, 2, -177], [45, 2, -167], [-45, 2, -167], ANCHOR.clientTerminal],
    radius: 35,
    clips: ['platform', 'arcade', 'hall', 'queue'],
    volume: 0.45,
    gap: 8,
  },
  gate: {
    at: [ANCHOR.connGate, ANCHOR.postmasterDoor],
    radius: 40,
    clips: ['slider', 'bolt'],
    volume: 0.51,
    gap: 12,
  },
  tickets: {
    at: [consoleAt(0), consoleAt(5), ANCHOR.pooler],
    radius: 20,
    clips: ['receipt', 'ticket', 'punch'],
    volume: 0.5,
    gap: 10,
    trigger: 'commit',
  },
  office: {
    at: [consoleAt(2), [-76, 2, backend.z], [76, 2, backend.z], ANCHOR.controlCenter],
    radius: 36,
    clips: ['typing', 'enter', 'space', 'clicks'],
    volume: 0.61,
    gap: 4,
  },
  crossing: {
    at: [
      [-91, 8, railZ],
      [91, 8, railZ],
    ],
    radius: 30,
    clips: ['bell'],
    volume: 0.38,
    gap: 23,
    trigger: 'station',
  },
  lift: {
    at: [[0, 2, backend.z - 6], ANCHOR.controlCenter, ANCHOR.logger],
    radius: 27,
    clips: ['elevator', 'latch', 'cable'],
    volume: 0.43,
    gap: 15,
  },
  pool: {
    at: [[0, deck.top, 0]],
    radius: CITY.buf.halfSpan + 32,
    clips: ['ripples', 'lapping', 'tide'],
    volume: 0.67,
    gap: 4,
  },
  yard: {
    at: [ANCHOR.handleAutovacuum, ANCHOR.vacDepot, ANCHOR.bgWriter, ANCHOR.checkpointer],
    radius: 59,
    clips: ['gears', 'clutch', 'winch'],
    volume: 0.58,
    gap: 5,
  },
  vacuum: {
    at: [ANCHOR.autovacLauncher],
    radius: 55,
    clips: ['hoist', 'motor'],
    volume: 0.52,
    gap: 12,
    trigger: 'vacuum',
  },
  vault: {
    at: [consoleAt(storageSite), ANCHOR.dataDir, ANCHOR.indexRow],
    radius: 56,
    clips: ['spindle', 'spool'],
    volume: 0.53,
    gap: 5,
  },
  disks: {
    // This is a sample of simulated block reads, not a count of physical seeks.
    at: [
      consoleAt(storageSite),
      ANCHOR.dataDir,
      [-52, -50, -72],
      [52, -50, -72],
      [0, -50, -82],
      ANCHOR.indexRow,
    ],
    radius: 54,
    clips: ['seek', 'pages', 'cartridge'],
    volume: 0.5,
    gap: 7,
    trigger: 'read',
  },
  writer: {
    at: [ANCHOR.walWriter, ANCHOR.walVault, ANCHOR.logicalDecoder],
    radius: 48,
    clips: ['rack', 'relay'],
    volume: 0.46,
    gap: 12,
  },
  junction: {
    at: [
      [-70, 2, -158],
      [66, 2, -158],
      [124, 2, -108],
      [-124, 2, -108],
      [124, 2, 96],
      [-124, 2, 89],
      [124, 2, 179],
      [-184, 2, -108],
    ],
    radius: 45,
    clips: ['tyres', 'crossing', 'cycle'],
    volume: 0.46,
    gap: 8,
  },
  eaves: {
    at: [
      [-38, 2, -148],
      [36, 2, -148],
      [48, 2, -109],
      [-49, 2, -109],
      [90, 2, -108],
      [132, 2, 18],
      [-130, 2, -63],
      [-218, 2, 45],
      [162, 2, 112],
      [-80, 2, 130],
      [39, 2, 192],
    ],
    radius: 33,
    clips: ['awning', 'gutter', 'rainpipe'],
    volume: 0.45,
    gap: 8,
  },
  // The two mobile emitters are sampled at the point of contact. Their
  // short tails continue even as the cab or a query flies out of range.
  flights: { at: [], radius: 12, clips: ['pod', 'rotor'], volume: 0.3, gap: 7, trigger: 'pod' },
  service: { at: [], radius: 1, clips: ['rise', 'lower'], volume: 0.51, gap: 0, trigger: 'ride' },
  archive: {
    at: [ANCHOR.archiver, ANCHOR.archiveStore],
    radius: 46,
    clips: ['feed', 'print'],
    volume: 0.55,
    gap: 8,
    trigger: 'archive',
  },
  loading: {
    at: [consoleAt(3), consoleAt(6)],
    radius: 38,
    clips: ['shutter', 'trolley', 'waggon'],
    volume: 0.51,
    gap: 8,
  },
  upperStair: {
    at: [
      [78, -7, -91],
      [73, -14, -90],
    ],
    radius: 24,
    clips: ['canopy', 'sluice'],
    volume: 0.42,
    gap: 11,
  },
  shaft: {
    at: [
      [75, -32, -90],
      [74, -44, -89],
    ],
    radius: 22,
    clips: ['bracket', 'pulley'],
    volume: 0.48,
    gap: 9,
  },
  drains: {
    at: [ANCHOR.osCache, ANCHOR.toastYard, ANCHOR.diskArray, ANCHOR.dataDir, [33, -50, -77]],
    radius: 35,
    clips: ['drip', 'drops', 'pipe', 'sump'],
    volume: 0.49,
    gap: 5,
  },
  dock: {
    at: [ANCHOR.standbyBRecv, ANCHOR.walReceiver, ANCHOR.replicaBuffers, ANCHOR.subscriber],
    radius: 72,
    clips: ['wake', 'dock'],
    volume: 0.61,
    gap: 6,
  },
  shore: {
    at: [consoleAt(4), ANCHOR.replicaClient, ANCHOR.walReceiver, ANCHOR.subscriber],
    radius: 85,
    clips: ['gull', 'call', 'ferry'],
    volume: 0.33,
    gap: 14,
  },
} as const satisfies Record<string, Source>

export type Place = keyof typeof sources
const places = Object.keys(sources) as Place[]
export function proximity(place: Place, ear: Ear, t: number) {
  const source: Source = sources[place]
  let d = Infinity
  if (place === 'rail') {
    // Closest point on the moving five-car train, including track elevation.
    if (ear.y < -12) return 0
    const dx = Math.max(0, Math.abs(carriageX(t) - ear.x) - 29)
    d = Math.hypot(dx, railZ - ear.z, 10.4 - ear.y)
  } else {
    // Prevent surface sounds leaking down through the plaza.
    const underground = ear.y < -12
    for (const [x, y, z] of source.at) {
      const belowGround = y < -12
      if (underground !== belowGround) continue
      d = Math.min(d, Math.hypot(x - ear.x, y - ear.y, z - ear.z))
    }
  }
  const f = Math.max(0, 1 - d / source.radius)
  return f * f * (3 - 2 * f)
}

function nearbyFlight(ear: Ear, fleet?: Fleet) {
  if (!fleet || ear.y < -5) return false
  for (let i = 0; i < fleet.count; i++) {
    const { label, pos } = fleet.locations[i]
    if (label === 'Lock wait') continue
    if ((pos.x - ear.x) ** 2 + (pos.y - ear.y) ** 2 + (pos.z - ear.z) ** 2 < sources.flights.radius ** 2)
      return true
  }
  return false
}

export class CityCues {
  private ready = new Map<Place, number>()
  private bags = new Map<Place, Takes<Cue>>()
  private ride?: Ride
  private reads = 0
  private lastTrain = -Infinity
  private local?: Place
  private next = 0
  private commits = 0
  private archived = 0
  constructor(private random = Math.random) {}
  update(t: number, ear: Ear, sim: Activity, ride?: Ride, fleet?: Fleet) {
    const read = (sim.stats.blksRead ?? 0) > this.reads
    this.reads = sim.stats.blksRead ?? 0
    const trade = sim.stats.commits > this.commits
    const copy = sim.wal.archived > this.archived
    this.commits = sim.stats.commits
    this.archived = sim.wal.archived
    const startRide = !!ride && this.ride !== ride
    this.ride = ride
    if (ride) {
      this.local = undefined
      this.next = t + 0.44
      if (startRide) return { place: 'service' as const, cue: ride, rate: 1, gain: 1 }
      return
    }
    // Leaving a building should not waste the first seconds in a new district.
    if (this.local && proximity(this.local, ear, t) < 0.12) {
      this.local = undefined
      this.next = Math.min(this.next, t + 0.35)
    }
    // One recording per pass, even if the player turns or runs with it.
    const phase = trainPhase(t)
    const pass = Math.floor(phase / Math.PI + 0.5)
    const speed = Math.abs(Math.cos(phase))
    let selected: Place | undefined,
      best = 0
    for (const place of places) {
      const src: Source = sources[place]
      if (t < (this.ready.get(place) ?? 0)) continue
      if (src.trigger !== 'train' && t < this.next) continue
      switch (src.trigger) {
        case 'ride':
          continue
        case 'pod':
          if (!nearbyFlight(ear, fleet)) continue
          break
        case 'read':
          if (!read) continue
          break
        case 'train':
          if (speed < 0.48 || pass === this.lastTrain) continue
          break
        case 'station':
          if (speed > 0.24 || Math.abs(carriageX(t) - ear.x) > 24) continue
          break
        case 'commit':
          if (!trade) continue
          break
        case 'archive':
          if (!copy) continue
          break
        case 'vacuum':
          if (!sim.autovac.workers.some((w) => w.active)) continue
          break
      }
      const near = place === 'flights' ? 0.66 : proximity(place, ear, t)
      if (near < 0.18) continue
      const weight =
        near + (src.trigger === 'train' ? 2 : src.trigger === 'pod' ? 0.12 : src.trigger ? 1 : 0)
      if (weight > best) {
        selected = place
        best = weight
      }
    }
    if (!selected) return
    const src: Source = sources[selected]
    let bag = this.bags.get(selected)
    if (!bag) {
      bag = new Takes(src.clips, this.random)
      this.bags.set(selected, bag)
    }
    const cue = bag.next()
    const rate = 0.956 + this.random() * 0.088
    const gain = 0.9 + this.random() * 0.18
    const duration = cues[cue][1] / rate
    this.ready.set(selected, t + duration + src.gap * (0.82 + this.random() * 0.48))
    if (selected === 'rail') {
      this.lastTrain = pass
      this.next = Math.max(this.next, t + 2)
    } else {
      this.local = selected === 'flights' ? undefined : selected
      this.next = t + duration + 1.2 + this.random() * 1.6
    }
    return { place: selected, cue, rate, gain }
  }
}
