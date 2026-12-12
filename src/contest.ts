import { commitURL, docs19, whispers } from './whispers.ts'

// The August shortlist included both the FK fast path and its batching
// optimization. Track only the fate of the named item on each marker.
export const entries = [
  {
    title: 'Foreign-key batching',
    plate: 'FK BATCHING',
    shape: 'split',
    date: '10 SEP',
    question:
      'A thousand new tickets reference one train. Can PG19’s foreign-key fast path save up those checks and probe in batches?',
    answers: [
      'Yes, all eligible checks are batched',
      'Only the per-row fast path survived',
      'Both optimizations were removed',
    ],
    win: 1,
    fate: 'Only batching was buried',
    story:
      'A missed flush after nested triggers or a subtransaction could let a bad reference commit. Batching came out on 10 September. For eligible keys, the direct index probe still runs once per row.',
    evidence: [
      ['Removal', commitURL('25649d6e791c2d803fff0ce8b69ed968028a5edc')],
      [
        'Surviving code',
        'https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/adt/ri_triggers.c#L450',
      ],
    ],
  },
  {
    title: 'REPACK (CONCURRENTLY)',
    plate: 'REPACK',
    shape: 'lamp',
    date: '19.0',
    question:
      'The last train is late. Can the dispatcher keep a long read transaction open on the table through the final file swap?',
    answers: [
      'Yes, CONCURRENTLY removes every conflict',
      'The command was reverted',
      'The swap must wait for that reader or fail',
    ],
    win: 2,
    fate: 'It shipped with a final lock',
    story:
      'Logical decoding captures writes during the rewrite. The final phase requests ACCESS EXCLUSIVE, which conflicts even with ACCESS SHARE. An open reader can hold up the swap, and other readers can queue behind it.',
    evidence: [
      ['REPACK', docs19('sql-repack')],
      ['Lock conflicts', docs19('explicit-locking')],
    ],
  },
  {
    title: 'Online data checksums',
    plate: 'ONLINE CHECKSUMS',
    shape: 'stone',
    date: '16 SEP',
    question:
      'The depot has checksums off. The operator has a beta runbook for turning them on while trains are running. Is the procedure still available in 19.0?',
    answers: [
      'No, arrange a clean shutdown first',
      'Yes, use ALTER SYSTEM online',
      'Checksums themselves are gone',
    ],
    win: 0,
    fate: 'The online switch was reverted',
    story:
      'Only the online transition was withdrawn on 16 September. Page checksums still exist. Plan a clean shutdown before using pg_checksums --enable on this cluster. A reload will not do it.',
    evidence: [
      ['Revert', commitURL('c05d5ce12366f1008e95b09a0a9b08a49818b0e1')],
      ['pg_checksums', docs19('app-pgchecksums')],
    ],
  },
  {
    title: 'FOR PORTION OF',
    plate: 'FOR PORTION OF',
    shape: 'stone',
    date: '15 SEP',
    question:
      'A track is booked from nine to five. Cancel just the hour from noon to one. Will DELETE … FOR PORTION OF split the booking into two surviving rows in PG19?',
    answers: [
      'Yes, the server keeps both ends',
      'Yes, with a temporal primary key',
      'No, split the booking explicitly',
    ],
    win: 2,
    fate: 'The time cut was reverted',
    story:
      'The proposed syntax could cut a hole in a time range. UPDATE and DELETE lost FOR PORTION OF on 15 September. Temporal constraints still work. They cannot turn one booking into two for you.',
    evidence: [
      ['Revert', commitURL('a9d2f7282407a32280c72cd99e243d62033de57b')],
      ['DELETE', docs19('sql-delete')],
    ],
  },
  {
    title: 'SQL property graphs',
    plate: 'SQL / PGQ',
    shape: 'stone',
    date: '07 SEP',
    question: 'Find every station reachable from Backend Row. Which route can a stock PG19 server take?',
    answers: [
      'CREATE PROPERTY GRAPH and GRAPH_TABLE',
      'WITH RECURSIVE over the connections',
      'Neither, recursion was reverted too',
    ],
    win: 1,
    fate: 'The graph syntax was reverted',
    story:
      'The SQL/PGQ patch left the branch on 7 September. A recursive query can still follow the edges. On a circular line, track visited stations or use CYCLE to stop a path from looping.',
    evidence: [
      ['Revert', commitURL('2b9e1aff4d3d933ae8ee377fef22c2af9c7797e8')],
      ['Recursive queries', docs19('queries-with')],
    ],
  },
  {
    title: 'postgres_fdw statistics',
    plate: 'postgres_fdw',
    shape: 'lamp',
    date: '19.0',
    question:
      'The remote station has fresh statistics. Can a direct ANALYZE of its foreign table try importing them instead of sampling rows across the link?',
    answers: ['Yes, enable import_stats', 'Yes, it always imports by default', 'The option was reverted'],
    win: 0,
    fate: 'The option shipped, default off',
    story:
      'Enable import_stats on the server or foreign table. If the import fails, ANALYZE falls back to row sampling. A successful import can still bring back stale numbers. The remote statistics are your responsibility.',
    evidence: [
      ['postgres_fdw', docs19('postgres-fdw')],
      ['Release notes', docs19('release-19')],
    ],
  },
] as const

export const gate = { x: 79, z: -208, area: 'Patch Graveyard' }
export const markers = entries.map(({ plate }, i) => ({
  x: gate.x + (i % 2 ? 4 : -4),
  z: gate.z - 6 - 5 * Math.floor(i / 2),
  area: plate,
}))
// Route to the reading position on the south side, never inside a solid.
export const stops = [gate, ...markers].map(({ x, z, area }, i) => ({
  x,
  z: z + (i ? 3 : 6),
  area,
  face: 0,
  y: 0,
}))
export function withinYard(p: { x: number; z: number; floor: number }) {
  if (Math.abs(p.floor) > 1.2 || Math.abs(p.x - gate.x) > 8 || p.z > gate.z + 6.75 || p.z < gate.z - 19)
    return -1
  return stops.findIndex(({ x, z }, i) =>
    i ? Math.hypot(p.x - x, p.z - z + 1.6) <= 2.26 : Math.abs(p.x - x) < 2.95 && p.z >= gate.z - 1.7,
  )
}

const storeKey = 'nightshift.patch-garden.19.0'
export class Register {
  marks = 0
  secrets = 0
  constructor(saved = '') {
    const parts = saved.split('.').map(Number)
    this.marks = parts[0] & ((1 << entries.length) - 1)
    this.secrets = parts[1] & ((1 << whispers.length) - 1)
  }
  get total() {
    let n = 0
    for (let seen = this.marks; seen; seen &= seen - 1) n++
    return n
  }
  get found() {
    return whispers.filter((_, i) => this.secrets & (1 << i)).length
  }
  read(i: number) {
    return !!(this.marks & (1 << i))
  }
  next(after = -1) {
    for (let n = 1; n <= entries.length; n++) {
      const i = (after + n) % entries.length
      if (!this.read(i)) return i + 1
    }
    return 0
  }
  record(i: number, secret = false) {
    if (secret) this.secrets |= 1 << i
    else this.marks |= 1 << i
    try {
      localStorage.setItem(storeKey, this.marks + '.' + this.secrets)
    } catch {}
  }
}
export function openRegister() {
  try {
    return new Register(localStorage.getItem(storeKey) ?? '')
  } catch {
    return new Register()
  }
}
