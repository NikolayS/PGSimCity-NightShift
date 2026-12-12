import { createBus } from '../upstream/src/core/bus'
import { createSim } from '../upstream/src/sim/model'
import { ANCHOR, CITY, backendPid, backendX } from '../upstream/src/world/layout'

export interface Point {
  x: number
  z: number
  y?: number
}
type Step = { prompt: string; evidence: string; options: [string, string?][] }

// Only console offsets are specific to Night Shift. The lab is elevated, with its access console below it.
export const spawn = { x: 0, z: CITY.backend.z - 42, yaw: Math.PI, pitch: 0.09 }
export const cases = [
  {
    x: 0,
    z: CITY.backend.z - 19,
    face: 2,
    area: 'Backend Row',
    name: 'The lock queue',
    scenario: 'lock-pileup',
    dispatch: 'Ticket sales froze at midnight. Trace the queue to the session that is holding up checkout.',
  },
  {
    x: ANCHOR.handleAutovacuum[0] + 3.5,
    z: ANCHOR.handleAutovacuum[2] - 5,
    face: 1,
    area: 'Maintenance Yard',
    name: 'The old snapshot',
    scenario: 'vacuum-blockade',
    dispatch: 'Dead versions are piling up in the sessions table. Find out what is holding back cleanup.',
  },
  {
    x: ANCHOR.planner[0] + 8,
    z: ANCHOR.planner[2] + 20,
    face: 0,
    area: 'Query Lab',
    name: 'The midnight sort',
    scenario: 'work-mem-spill',
    dispatch: 'A report is spilling to disk. Reach the ground console beneath the elevated Query Lab.',
  },
  {
    x: ANCHOR.archiver[0],
    z: ANCHOR.archiver[2] + 17,
    face: 0,
    area: 'WAL Archive',
    name: 'The stalled archive',
    scenario: 'wal-flood',
    dispatch:
      'Completed WAL files are waiting on the primary. Inspect the archiver before the volume fills.',
  },
  {
    x: ANCHOR.standbyBRecv[0],
    z: ANCHOR.standbyBRecv[2] - 18,
    face: 2,
    area: 'Standby B',
    name: 'The late replica',
    scenario: 'replication-lag',
    dispatch: 'The standby timetable is behind. Find where the last train’s updates are waiting.',
  },
]

export const storageSite = 7
export const sites: (Point & { face: number; area: string })[] = [
  ...cases,
  { x: backendX(0), z: CITY.backend.z - 10, face: 2, area: 'PID ' + backendPid(0) },
  { x: ANCHOR.archiveStore[0] - 12, z: ANCHOR.archiveStore[2] + 13, face: 0, area: 'Archive destination' },
  { x: 30, z: -38, y: CITY.storage.y, face: 2, area: 'Data Directory' },
]
export const siteCase = [0, 1, 2, 3, 4, 0, 3, 4]
export const budgets = [1, 2, 4, 8, 16]

const mib = (n: number) => (n / 1048576).toFixed(2) + ' MiB'
const lsn = (n: number) =>
  Math.floor(n / 4294967296)
    .toString(16)
    .toUpperCase() +
  '/' +
  (n >>> 0).toString(16).toUpperCase()
const count = (n: number) => Math.round(n).toLocaleString('en-US')

export class Shift {
  index = 0
  phase = 0
  misses = 0
  seconds = 0
  steps: Step[] = []
  restored: string[] = []
  outcome = ''
  alarm = ''
  sample = ''
  lab?: { mb: number; files: number; bytes: number }
  get targetId() {
    return this.phase > 0 && this.index === 0 ? 5 : this.phase > 0 && this.index === 3 ? 6 : this.index
  }
  get target() {
    return sites[this.targetId]
  }
  get needSample() {
    return !this.phase && !this.sample && (this.index === 1 || this.index === 4)
  }
  get inLab() {
    return this.index === 2 && this.phase === 1
  }
  get dispatch() {
    if (this.targetId === 5)
      return (
        'The blocker PID maps to ' +
        this.target.area +
        '. Follow the signs to its original console. The owner has approved rollback.'
      )
    if (this.targetId === 6)
      return 'The command failed at the destination. Reach the archive store to restore access and verify retries.'
    return this.current.dispatch
  }
  observe() {
    if (!this.needSample) return
    const s = this.sim.state
    const table = s.tables.find((t) => t.def.id === 'sessions')!
    const b = s.replication.standbys[1]
    const reading = () =>
      this.index === 1
        ? String(s.xminHorizon).padEnd(11) + count(table.deadTuples)
        : lsn(b.flushedLsn).padEnd(14) + lsn(b.appliedLsn)
    const before = reading(),
      gap = b.flushedLsn - b.appliedLsn
    this.tick(5)
    this.sample =
      (this.index === 1 ? 'Time   xmin       sessions dead' : 'Time   B flushed     B replayed') +
      '\n 0 s   ' +
      before +
      '\n+5 s   ' +
      reading()
    if (this.index === 4) this.sample += '\nGap    ' + mib(gap) + ' → ' + mib(b.flushedLsn - b.appliedLsn)
    this.step.evidence = this.sample
    if (this.index === 1) {
      this.step.evidence += '\nOldest snapshot now ' + Math.round(s.oldestSnapshotAge) + ' model s'
      this.steps[1].evidence =
        'Oldest snapshot   ' +
        Math.round(s.oldestSnapshotAge) +
        ' model s\nCleanup horizon   ' +
        s.xminHorizon +
        '\nAfter SELECT      REPEATABLE READ\nbackend_xmin      ' +
        s.xminHorizon +
        '\nState             idle in transaction'
    } else
      this.steps[1].evidence =
        'Replay paused    ' +
        (b.replayPaused ? 'yes' : 'no') +
        '\nFlushed − replayed    ' +
        mib(b.flushedLsn - b.appliedLsn) +
        '\nApply constraint      ' +
        (s.knobs.standbyBSlowApply ? 'confirmed' : 'none')
  }
  benchmark(mb: number) {
    if (!this.inLab || !budgets.includes(mb)) return
    const trial = new Shift(2)
    trial.sim.setKnob('workMem', mb)
    trial.tick(5)
    const stats = trial.sim.state.workMem
    const bytes = stats.tempBytes,
      files = stats.tempFiles
    trial.tick(12)
    return (this.lab = { mb, bytes: stats.tempBytes - bytes, files: stats.tempFiles - files })
  }
  get trialReport() {
    if (!this.lab) return 'Test a budget to measure new temporary files.'
    const { mb, bytes, files } = this.lab
    return mb + ' MiB   /   ' + files + ' new files   /   ' + mib(bytes) + ' written'
  }
  // Each terminal gets its own reproducible snapshot. Navigation time cannot skip the incident.
  sim = createSim(createBus(), { maxStep: 1 / 15, scheduledBackups: false })
  constructor(
    index = 0,
    readonly single = false,
  ) {
    this.stage(index)
  }
  get current() {
    return cases[this.index]
  }
  get step() {
    return this.steps[this.phase]
  }
  get done() {
    return this.index >= cases.length
  }
  get recovered() {
    return this.phase === 2
  }
  get count() {
    return (this.single ? 0 : this.index) + Number(this.recovered)
  }
  get score() {
    return Math.max(0, this.count * 200 + (this.phase === 1 ? 75 : 0) - this.misses * 25)
  }
  private tick(n: number) {
    for (let i = 0; i < n * 15; i++) this.sim.update(1 / 15)
  }
  private stage(index: number) {
    this.index = index
    this.phase = 0
    this.steps = []
    this.lab = undefined
    this.sample = ''
    if (this.done) return
    this.sim.reset()
    this.sim.runScenario(this.current.scenario)
    if (index === 3) this.sim.setKnob('walGArchiveCredentialsValid', false)
    this.tick(index === 1 ? 59 : 13)
    const s = this.sim.state
    switch (index) {
      case 0: {
        const edge = s.locks[0],
          waiter = backendPid(edge.waiter),
          holder = backendPid(edge.holder)
        if (edge.holder !== 0) throw Error('The lock scenario changed its holder')
        this.alarm = s.backends.filter((b) => b.state === 'blocked').length + ' blocked'
        this.steps = [
          {
            prompt: 'Which query identifies the direct blocker for this checkout?',
            evidence:
              'PID ' +
              waiter +
              '  /  waiting for a lock on ' +
              s.tables[edge.table].def.name +
              '\n' +
              this.alarm +
              ' backend slots in the model',
            options: [
              ['SELECT pg_backend_pid();', 'That returns your own process ID.'],
              ['SELECT pg_blocking_pids(' + waiter + ');'],
              [
                'SELECT count(*) FROM pg_locks;',
                'A count includes granted locks and cannot name a blocker.',
              ],
            ],
          },
          {
            prompt:
              'You are at the holder’s original console. Its owner has approved discarding this transaction. Release its locks.',
            evidence:
              'Waiting PID ' +
              waiter +
              '  →  blocker ' +
              holder +
              '\n' +
              s.backends[edge.holder].sql +
              '\n' +
              (s.backends[edge.holder].state === 'idle_in_xact'
                ? 'idle in transaction'
                : s.backends[edge.holder].state),
            options: [
              ['Cancel the waiting checkout', 'That leaves the conflicting lock in place.'],
              [
                'Cancel the holder’s current statement',
                'The holder has no running statement. Its transaction is still open.',
              ],
              ['ROLLBACK; in the holder’s own session'],
            ],
          },
        ]
        break
      }
      case 1: {
        const table = s.tables.find((t) => t.def.id === 'sessions')!
        this.alarm = count(table.deadTuples) + ' dead versions'
        this.steps = [
          {
            prompt: 'Which condition can make dead versions ineligible for removal?',
            evidence:
              'sessions   /   ' +
              this.alarm +
              '\nAutovacuum enabled   /   oldest snapshot ' +
              Math.round(s.oldestSnapshotAge) +
              ' model s',
            options: [
              ['A snapshot that can still see them'],
              [
                'An outdated row count',
                'The estimate affects scheduling and plans. It does not make a tuple visible.',
              ],
              [
                'A cold buffer pool',
                'Cache residency affects read cost. Snapshot rules determine visibility.',
              ],
            ],
          },
          {
            prompt:
              'The owner confirmed an abandoned session with no work to keep. Its identity was rechecked. How do you release the snapshot?',
            evidence:
              'Oldest snapshot   ' +
              Math.round(s.oldestSnapshotAge) +
              ' model s\nCleanup horizon   ' +
              s.xminHorizon +
              '\nAfter SELECT      REPEATABLE READ\nbackend_xmin      ' +
              s.xminHorizon +
              '\nState             idle in transaction',
            options: [
              ['Run ANALYZE', 'Statistics collection cannot end another session’s transaction.'],
              ['Terminate the verified abandoned session'],
              ['Lower the autovacuum threshold', 'More frequent vacuuming cannot bypass a snapshot.'],
            ],
          },
        ]
        break
      }
      case 2: {
        this.alarm = count(s.workMem.tempFiles) + ' temp files'
        this.steps = [
          {
            prompt: 'Which limit makes both nodes in the example plan spill?',
            evidence:
              'work_mem = ' +
              s.knobs.workMem +
              'MB   /   hash_mem_multiplier = 2\nExample · sort 3 MiB / hash 6 MiB\nMixed workload · total temporary writes   ' +
              mib(s.workMem.tempBytes),
            options: [
              [
                'The size of shared_buffers',
                'Sort and hash work areas are separate from the shared buffer pool.',
              ],
              ['The WAL segment size', 'Temporary query work files do not use the WAL segment budget.'],
              ['The per-operation work_mem budget'],
            ],
          },
          {
            prompt:
              'For the next run in an explicit transaction, test the smallest listed budget that avoids spills. Keep the change local to the transaction.',
            evidence:
              'Example · sort 3 MiB / hash 6 MiB\nEach hash can use 2 × work_mem\nTrial totals include two-hash plans too.',
            options: [
              ["SET LOCAL work_mem = '4MB';"],
              [
                "SET work_mem = '4MB';",
                'A plain SET can affect later transactions in this pooled session.',
              ],
              ["SET LOCAL maintenance_work_mem = '4MB';", 'This setting does not fund a query sort.'],
            ],
          },
        ]
        break
      }
      case 3: {
        const a = s.disasterRecovery.archive
        this.alarm = a.queueSegments + ' segments queued'
        this.steps = [
          {
            prompt: 'Which view counts successful archives and reported failures?',
            evidence:
              'pg_wal   /   ' +
              mib(a.pgWalBytes) +
              '\nCompleted WAL pending   ' +
              a.queueSegments +
              ' segments',
            options: [
              ['pg_stat_replication', 'WAL sender progress does not verify archival.'],
              ['pg_stat_archiver'],
              ['pg_stat_checkpointer', 'Checkpoints do not confirm successful archive copies.'],
            ],
          },
          {
            prompt: 'The archive destination is rejecting writes. How do you preserve the recovery chain?',
            evidence:
              'Failed attempts   ' +
              a.failedAttempts +
              '\nArchive command   rejected by destination\nWAL-G access      ' +
              (s.knobs.walGArchiveCredentialsValid ? 'valid' : 'invalid'),
            options: [
              ['Request a checkpoint', 'A checkpoint cannot repair the failing archive command.'],
              [
                'Raise max_wal_size',
                'That affects checkpoint pressure. The archive would still reject uploads.',
              ],
              ['Restore authorized archive access and verify retries'],
            ],
          },
        ]
        break
      }
      case 4: {
        const [a, b] = s.replication.standbys
        this.alarm = mib(b.flushedLsn - b.appliedLsn) + ' replay gap'
        this.steps = [
          {
            prompt: 'Which stage is demonstrably behind on standby B?',
            evidence:
              'Standby   Flushed      Replayed\nA         ' +
              lsn(a.flushedLsn).padEnd(13) +
              lsn(a.appliedLsn) +
              '\nB         ' +
              lsn(b.flushedLsn).padEnd(13) +
              lsn(b.appliedLsn),
            options: [
              ['Replay of WAL already flushed on B'],
              [
                'WAL delivery to both standbys',
                'The flushed positions show what arrived and was persisted. You need a primary position to assess delivery.',
              ],
              ['WAL archival on the primary', 'The gap is between two local positions on B.'],
            ],
          },
          {
            prompt:
              'Standby B replays WAL more slowly than it arrives. Restore freshness while keeping B a standby.',
            evidence:
              'Replay paused    ' +
              (b.replayPaused ? 'yes' : 'no') +
              '\nFlushed − replayed    ' +
              mib(b.flushedLsn - b.appliedLsn) +
              '\nApply constraint      ' +
              (s.knobs.standbyBSlowApply ? 'confirmed' : 'none'),
            options: [
              [
                'SELECT pg_wal_replay_resume();',
                'Replay is already running. Resume only helps when recovery is paused.',
              ],
              ['Restore replay capacity and check the gap again'],
              [
                'Reconnect the WAL receiver',
                'The missing work is already on disk. Reconnecting will not apply it.',
              ],
            ],
          },
        ]
        break
      }
    }
  }
  private repair() {
    const s = this.sim.state,
      a = s.disasterRecovery.archive,
      b = s.replication.standbys[1]
    switch (this.index) {
      case 0:
        this.sim.setKnob('lockContention', false)
        this.tick(1)
        if (s.locks.length || s.backends.some((b) => b.state === 'blocked')) return false
        this.outcome =
          'Ending the transaction released the conflicting lock. The model now shows no blocked backends.'
        this.restored[0] = '0 blocked'
        break
      case 1: {
        const before = s.xminHorizon
        if (!this.sim.chooseScenario('terminate-transaction')) return false
        this.tick(1)
        if (s.xminHorizon <= before || s.knobs.longRunningXact) return false
        this.restored[1] = 'xmin advanced'
        this.outcome =
          'The cleanup horizon advanced from ' +
          before +
          ' to ' +
          s.xminHorizon +
          '. Vacuum can now reclaim eligible versions for reuse. The table has not instantly shrunk.'
        break
      }
      case 2: {
        this.sim.setKnob('workMem', this.lab!.mb)
        this.tick(5)
        const files = s.workMem.tempFiles,
          commits = s.stats.commits
        this.tick(12)
        if (s.workMem.tempFiles !== files || s.stats.commits === commits || s.workMem.spillingNodes)
          return false
        this.restored[2] = '0 new files'
        this.outcome =
          'After in-flight work drained, new executions added no temp files over 12 model seconds. The model changes the fixed workload’s budget. SET LOCAL scopes the real change to a transaction.'
        break
      }
      case 3: {
        const start = s.wal.archived
        const target = a.archivedThroughLsn + a.queueSegments * s.wal.segmentSize
        this.sim.setKnob('walGArchiveCredentialsValid', true)
        this.tick(5)
        if (a.queueSegments || s.wal.archived <= start || a.archivedThroughLsn < target) return false
        this.restored[3] = 'queue empty'
        this.outcome =
          count(s.wal.archived - start) +
          ' segments archived. The model’s continuous archive reached ' +
          lsn(a.archivedThroughLsn) +
          '. The ready queue drained. A successful retry alone cannot prove a backup is restorable.'
        break
      }
      case 4: {
        const before = b.flushedLsn - b.appliedLsn,
          position = b.appliedLsn
        this.sim.setKnob('standbyBSlowApply', false)
        this.tick(5)
        if (b.appliedLsn <= position || b.flushedLsn - b.appliedLsn >= before) return false
        this.restored[4] = mib(b.flushedLsn - b.appliedLsn) + ' gap'
        this.outcome =
          'Replay advanced to ' +
          lsn(b.appliedLsn) +
          '. The local gap narrowed without promoting B. This comparison does not measure end-to-end lag from the primary.'
        break
      }
    }
    return true
  }
  get labIssue() {
    if (!this.inLab || !this.lab) return ''
    if (this.lab.files) return 'The plan is still spilling. Test a higher budget.'
    return this.lab.mb !== 4
      ? 'That works, but a smaller budget avoids spills too. Try a lower setting.'
      : ''
  }
  respond(i: number) {
    const option = this.step?.options[i]
    if (!option || this.needSample) return false
    if (this.inLab && i === 0 && !this.lab) return false
    if (option[1] || (i === 0 && this.labIssue)) {
      this.misses++
      return false
    }
    if (this.phase === 1 && !this.repair()) {
      this.stage(this.index)
      return false
    }
    this.phase++
    return true
  }
  advance() {
    if (this.recovered) this.stage(this.index + 1)
  }
}
