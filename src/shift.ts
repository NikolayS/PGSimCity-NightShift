export interface Point {
  x: number
  z: number
}
type Step = { prompt: string; evidence: string; options: [string, string?][] }
interface Incident extends Point {
  area: string
  name: string
  color: number
  face: number
  alarm: string
  dispatch: string
  steps: [Step, Step]
  outcome: string
  restored: string
}

// A second field explains a rejected action. Only the actions on these cards are simulated.
export const cases: Incident[] = [
  {
    x: 8,
    z: 16,
    face: -1,
    color: 0xff3140,
    area: 'Backend Row',
    name: 'The lock queue',
    alarm: '18 waiting',
    dispatch:
      'Ticket sales froze at midnight. Trace the lock queue at Backend Row and get checkouts moving again.',
    steps: [
      {
        prompt: 'Checkout is waiting on a lock. Find the session directly blocking it.',
        evidence:
          'pg_stat_activity   /   checkout\npid    state     wait_event_type\n816    active    Lock',
        options: [
          [
            'SELECT pg_backend_pid();',
            'This returns your own process ID. Look for the processes blocking checkout.',
          ],
          ['SELECT pg_blocking_pids(816);'],
          [
            'SELECT count(*) FROM pg_locks;',
            'A lock count includes granted locks. It cannot tell us who is blocking PID 816.',
          ],
        ],
      },
      {
        prompt:
          'The owner has approved discarding the abandoned import. Its identity was rechecked. Release its transaction locks.',
        evidence:
          'pg_blocking_pids(816)  →  {417}\n417  importer  idle in transaction\n     open for 42 min  /  sole blocker',
        options: [
          [
            'SELECT pg_cancel_backend(417);',
            'Cancel targets a running statement. The importer is idle with an open transaction.',
          ],
          [
            'SELECT pg_cancel_backend(816);',
            'That cancels a checkout. The importer still holds its locks.',
          ],
          ['SELECT pg_terminate_backend(417);'],
        ],
      },
    ],
    outcome:
      'The importer disconnected and its transaction rolled back. A fresh check finds no blockers for checkout. The ticket queue is moving.',
    restored: '0 waiting',
  },
  {
    x: -19,
    z: -8,
    face: 0,
    color: 0xb977ff,
    area: 'Vacuum Yard',
    name: 'The old snapshot',
    dispatch: 'Dead rows are piling up in sessions. Find out why the cleanup crew keeps coming back empty.',
    alarm: '620k held',
    steps: [
      {
        prompt: 'A vacuum just finished. What could prevent it from reclaiming these versions?',
        evidence:
          'VACUUM VERBOSE  /  public.sessions\n620000 are dead but not yet removable\nNo prepared transactions or slots',
        options: [
          ['An old transaction snapshot still needs them'],
          [
            'The autovacuum launcher is offline',
            'Even this manual run could not remove the rows. Check what is keeping old versions visible.',
          ],
          [
            'The planner needs fresh table statistics',
            'Statistics guide plans. Vacuum must keep tuples that might still be visible.',
          ],
        ],
      },
      {
        prompt:
          'The report owner has finished reading. You are at their original read-only console. Release its snapshot, then reclaim reusable space.',
        evidence:
          'reporter  /  REPEATABLE READ\nbackend_xmin   open for   in transaction\n214082         2h 11m     yes',
        options: [
          ['ANALYZE public.sessions;', 'ANALYZE refreshes statistics. The old snapshot remains open.'],
          ['COMMIT;  →  VACUUM public.sessions;'],
          [
            'VACUUM public.sessions;  →  COMMIT;',
            'VACUUM cannot run inside this transaction. End the report first.',
          ],
        ],
      },
    ],
    outcome:
      'The read-only report ended. A separate VACUUM reclaimed the obsolete versions for reuse inside the table. Its file can stay the same size.',
    restored: '0 held',
  },
  {
    x: -40,
    z: -27,
    face: -1,
    color: 0x48dffa,
    area: 'Query Lab',
    name: 'The midnight sort',
    dispatch:
      'The departures board refreshes too slowly. Investigate the nightly report without changing other sessions.',
    alarm: '6.4 s sort',
    steps: [
      {
        prompt: 'Which part of this captured execution plan wrote temporary data?',
        evidence:
          'Sort  /  ORDER BY departure\n  Sort Method: external merge  Disk: 8192kB\n  → Seq Scan on departures',
        options: [
          [
            'The sequential scan',
            'The scan reads the input. Look for the node reporting a disk-based method.',
          ],
          ['The report’s hash join', 'This plan has no hash join. Follow the sort method.'],
          ['The external merge sort'],
        ],
      },
      {
        prompt:
          'The rerun is inside an explicit transaction. Use the tested budget for this transaction only.',
        evidence:
          'One sort, one worker  /  work_mem = 4MB\nTest at 16MB  →  quicksort, memory 12 MiB\nApproved peak per sort  16 MiB',
        options: [
          ["SET LOCAL work_mem = '16MB';"],
          [
            "SET work_mem = '16MB';",
            'A plain SET can survive commit and affect later statements on this pooled connection.',
          ],
          [
            "SET LOCAL maintenance_work_mem = '16MB';",
            'Maintenance memory does not set the sort allowance for a SELECT.',
          ],
        ],
      },
    ],
    outcome:
      'The rerun sorted in memory and committed. The local setting expired. Each sort can use its own allowance, so concurrency matters.',
    restored: '0.3 s sort',
  },
  {
    x: 17,
    z: -40,
    face: 2,
    color: 0xffad33,
    area: 'WAL Archive',
    name: 'No room for WAL',
    dispatch:
      'Completed WAL segments are backing up on the primary. Track the archive failure before the volume fills.',
    alarm: '93% full',
    steps: [
      {
        prompt: 'Which view tracks successful and failed attempts to archive completed WAL files?',
        evidence:
          'primary  /  archive_mode = on\npg_wal volume  93% used  ↑\narchive_status  172 files ready',
        options: [
          [
            'pg_stat_replication',
            'This shows WAL senders. A healthy streaming connection does not prove archives are arriving.',
          ],
          ['pg_stat_archiver'],
          [
            'pg_stat_checkpointer',
            'Checkpoints and the archiver do different work. We need archive attempts.',
          ],
        ],
      },
      {
        prompt:
          'Keep the recovery chain intact and clear the backlog. The storage team can extend the archive volume now.',
        evidence:
          'failed_count    72 → 88 in 5 min\narchive command  /  No space left on device\narchive destination  100% full',
        options: [
          [
            'Run another checkpoint',
            'The archiver still needs room at the destination. A checkpoint cannot make this copy succeed.',
          ],
          [
            'Raise max_wal_size',
            'That changes checkpoint behavior. It gives the archive destination no more storage.',
          ],
          ['Extend the destination and verify retries'],
        ],
      },
    ],
    outcome:
      'Archive retries succeeded. We checked the expected segments at the destination and the queue drained. After a checkpoint the primary recycled eligible WAL.',
    restored: '68% full',
  },
  {
    x: 40,
    z: 22,
    face: 1,
    color: 0xff7740,
    area: 'Standby Pier',
    name: 'The silent replica',
    dispatch: 'The last train has vanished from the standby timetable. Find where its updates stopped.',
    alarm: '256 MiB gap',
    steps: [
      {
        prompt: 'The streaming standby is connected. Where is this backlog building?',
        evidence:
          'standby  /  two samples, 60 s apart\nreceive LSN   0/8C000000 → 0/90000000\nreplay LSN    0/80000000 → 0/80000000',
        options: [
          ['Between receiving WAL and replaying it'],
          [
            'Before WAL leaves the primary',
            'The receive position advanced on the standby. The replay position did not.',
          ],
          [
            'In the primary’s archive command',
            'Streaming has already delivered new WAL here. Check what the standby has applied.',
          ],
        ],
      },
      {
        prompt:
          'The planned inspection is over. The owner approved resuming replay. Keep this server a standby.',
        evidence:
          'pg_is_in_recovery()                true\npg_get_wal_replay_pause_state()    paused\nPromotion pending                  no',
        options: [
          [
            'SELECT pg_switch_wal();',
            'Switching segments on the primary would not restart replay. This console is on a standby.',
          ],
          ['SELECT pg_wal_replay_resume();'],
          [
            'Reconnect the WAL receiver',
            'The receiver is still making progress. Reconnecting does not clear the replay pause.',
          ],
        ],
      },
    ],
    outcome:
      'Replay resumed. The receive and replay positions converged at the next check. The standby timetable shows the last train again.',
    restored: '0 MiB gap',
  },
]

export class Shift {
  index = 0
  phase = 0
  misses = 0
  seconds = 0
  get current() {
    return cases[this.index]
  }
  get step() {
    return this.current?.steps[this.phase]
  }
  get done() {
    return this.index >= cases.length
  }
  get recovered() {
    return this.phase === 2
  }
  get count() {
    return this.index + Number(this.recovered)
  }
  get score() {
    return Math.max(0, this.count * 200 + (this.phase === 1 ? 75 : 0) - this.misses * 25)
  }
  respond(i: number) {
    const option = this.step?.options[i]
    if (!option) return false
    if (option[1]) {
      this.misses++
      return false
    }
    this.phase++
    return true
  }
  advance() {
    if (this.recovered) {
      this.index++
      this.phase = 0
    }
  }
}

export const cars = [
  [-4.17, 26, 2, 0xe6a031],
  [4.13, 31, 0, 0x678294],
  [-4.1, -17, 0, 0xa8bfc7],
  [44, -24, 2, 0x8a8eaa],
  [-52, 22, 0, 0xdab155],
]
const lane = (p: number) => Math.abs(p - 48 * Math.round(p / 48))
export function walkable(x: number, z: number) {
  if (Math.abs(x) > 56.2 || Math.abs(z) > 56.2 || Math.min(lane(x), lane(z)) > 8.85) return false
  if (lane(z) < 1.08 && Math.abs(lane(x) - 16) < 0.76) return false
  for (const car of cars) if (Math.abs(car[0] - x) < 1.36 && Math.abs(car[1] - z) < 2.68) return false
  for (const t of cases) {
    const side = t.face % 2 !== 0
    if (Math.abs(x - t.x) < (side ? 0.66 : 1.02) && Math.abs(z - t.z) < (side ? 1.02 : 0.66)) return false
  }
  const along = (p: number) => Math.abs(Math.abs(p) - 24 * Math.round((Math.abs(p) - 12) / 24) - 12)
  if (Math.abs(lane(x) - 6.17) < 0.38 && along(z) < 0.38) return false
  if (Math.abs(lane(z) - 6.17) < 0.38 && along(x) < 0.38) return false
  return true
}

const size = 115,
  mid = 57
const index = (x: number, z: number) => x + mid + size * (z + mid)
const point = (i: number) => ({ x: (i % size) - mid, z: Math.floor(i / size) - mid })
const routes = new Map<Point, Int32Array>()
const directions = [1, -1, -size, size]
// Flood out from all usable faces once per incident so an off-course player always gets a route home.
function field(goal: Point) {
  const next = new Int32Array(size * size).fill(-1)
  const queue: number[] = []
  for (let z = goal.z - 2; z <= goal.z + 2; z++)
    for (let x = goal.x - 2; x <= goal.x + 2; x++) {
      if (walkable(x, z) && Math.hypot(x - goal.x, z - goal.z) < 1.7) {
        const i = index(x, z)
        queue.push(i)
        next[i] = i
      }
    }
  for (let j = 0; j < queue.length; j++) {
    const i = queue[j],
      a = point(i)
    for (const dir of directions) {
      const n = i + dir
      if (next[n] !== -1) continue
      const b = point(n)
      if (!walkable(b.x, b.z) || !walkable((a.x + b.x) / 2, (a.z + b.z) / 2)) continue
      next[n] = i
      queue.push(n)
    }
  }
  routes.set(goal, next)
  return next
}
export function route(from: Point, goal: Point) {
  const next = routes.get(goal) ?? field(goal)
  let i = index(Math.round(from.x), Math.round(from.z))
  if (next[i] === -1) {
    let min = Infinity
    for (const offset of [-size - 1, -size, -size + 1, -1, 1, size - 1, size, size + 1]) {
      const n = index(Math.round(from.x), Math.round(from.z)) + offset
      if (next[n] < 0) continue
      const p = point(n),
        dist = Math.hypot(p.x - from.x, p.z - from.z)
      if (dist < min) {
        i = n
        min = dist
      }
    }
  }
  const path: Point[] = []
  while (next[i] >= 0) {
    path.push(point(i))
    if (i === next[i]) break
    i = next[i]
  }
  return path
}
