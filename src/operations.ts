import { changeMiBPerSecond, ordersPerSecond, walKiB, writeRate, writeSlots, writeTps } from './workload'

// Scenario values are a capacity exercise, not performance predictions.
export const rushJobs = [
  {
    name: 'Rush hour',
    alarm: 'Lock queue',
    route: [0, 2],
    messages: [
      'Rook queued a schema change during rush hour. Clear the line while preserving healthy traffic.',
      'A different queue is slowing the city. Investigate the LWLock samples at the Query Lab.',
    ],
  },
  {
    name: 'The cleanup crew',
    alarm: 'Dead tuples',
    route: [1, 3],
    messages: [
      'Dead versions are piling up in orders. Set an autovacuum threshold that fits the worker budget.',
      'A separate bloated table needs its disk back. Plan a live pg_repack at the WAL Archive.',
    ],
  },
  {
    name: 'The crossing',
    alarm: `50 TiB · ${writeRate}`,
    route: [6, 4],
    messages: [
      'Upgrade PostgreSQL 17 to 18 under load. Prepare a green cluster without dropping a single order.',
      'Orders are still flowing. Catch up at Standby B, then switch to the new writer inside the gateway budget.',
    ],
  },
] as const
export const waits = [
  {
    event: 'Lock / relation',
    trace:
      'PID 88   AccessShareLock      granted\nPID 91   AccessExclusiveLock  waiting on 88\nPID 94   AccessShareLock      waiting on 91',
    clue: 'A long report still needs to finish. The queued ALTER runs in its own transaction and may be retried.',
    options: [
      'Cancel reader 94',
      'Cancel DDL 91, retry later with a short lock_timeout',
      'Raise max_locks_per_transaction',
    ],
    answer: 1,
    why: 'An earlier incompatible waiter can block later readers. Remove the waiting ALTER, then retry outside its old transaction.',
  },
  {
    event: 'Lock / transactionid',
    trace:
      'PID 51   UPDATE seat 14  · idle in transaction\nPID 53   UPDATE seat 14  · waiting for XID 734\npg_blocking_pids(53) → {51}',
    clue: 'The holder confirmed an abandoned edit and can roll it back in its own session.',
    options: [
      'Roll back session 51’s edit at the source',
      'Cancel the idle session’s last statement',
      'Shorten deadlock_timeout',
    ],
    answer: 0,
    why: 'A row conflict often appears as a wait on the transaction ID. The open transaction holds the lock.',
  },
  {
    event: 'LWLock / LockManager',
    trace:
      '3,200 clients · 480 partitions per plan\nMany relation locks outside fast path\nNo persistent heavyweight blocker',
    clue: 'The query omitted a known partition key. A targeted version with a constant filter gives the same rows.',
    options: [
      'Look for a single blocking PID to terminate',
      'Increase lock_timeout',
      'Prune partitions at plan time and cap active queries',
    ],
    answer: 2,
    why: 'Planning fewer partitions reduces relation locks. Runtime pruning alone can still leave locks on pruned partitions.',
  },
  {
    event: 'LWLock / BufferContent',
    trace:
      '98% of writes hit one shared counter page\nDistinct rows · high buffer hit rate\nNo transactionid queue',
    clue: 'The counters are additive. Each gate can keep a partial count on a different page.',
    options: [
      'Shard the hot writes and combine totals',
      'Retry the schema change',
      'Increase shared_buffers to cache the same page',
    ],
    answer: 0,
    why: 'The page is already in memory. Spread the modifications across pages to reduce concurrent access to its contents.',
  },
  {
    event: 'LWLock / SubtransSLRU',
    trace:
      'ORM import · 600 writing savepoints per tx\nSubtransaction cache overflow observed\npg_stat_slru · subtransaction · blks_read ↑',
    clue: 'Each batch is independent. The ORM opens an unnecessary nested transaction per row.',
    options: [
      'Raise the lock table size',
      'Batch commits and eliminate redundant savepoints',
      'Start another autovacuum worker',
    ],
    answer: 1,
    why: 'Overflow pushes visibility checks toward pg_subtrans. Bound transactions and avoid needless writing subtransactions.',
  },
]
const pitfalls = [
  [
    'Canceling PID 94 leaves the waiting DDL in front of every new reader.',
    '',
    'max_locks_per_transaction sizes shared lock storage. It does not change who must wait.',
  ],
  [
    '',
    'An idle session has no running statement to cancel. Its transaction is still open.',
    'The deadlock check cannot resolve a one-way wait. There is no cycle.',
  ],
  [
    'An LWLock has no single SQL blocker for pg_blocking_pids to identify.',
    'lock_timeout cannot reduce contention inside the lock manager.',
    '',
  ],
  [
    '',
    'The DDL is unrelated. These writers contend on one cached page.',
    'Caching a hot page does not let independent writers modify its contents simultaneously.',
  ],
  [
    'More heavyweight lock slots cannot expand the per-backend subtransaction cache.',
    '',
    'Vacuum cannot remove nested savepoints from an active import.',
  ],
]
export const factors = [0.001, 0.005, 0.02, 1.1]
export const repackReserve = 2.6
export const rates = [1, 2, 4]
export const applies = [120, 240, 360]
export const copyEstimate = (rate: number) => {
  const seconds = (50 * 1024) / rate
  return {
    seconds,
    retained: (seconds * writeTps * walKiB) / 1024 ** 3,
    backlog: seconds * changeMiBPerSecond,
  }
}
export class Operations {
  round = 0
  factor = -1
  get limit() {
    // REL_18_7 relation_needs_vacanalyze compares float4 estimates and thresholds.
    const scaled = Math.fround(100_000_000 * Math.fround(factors[this.factor]))
    return Math.min(100_000_000, Math.fround(50 + scaled))
  }
  get trigger() {
    // Above 2^24, adding a single tuple can still round to the threshold.
    const limit = this.limit
    let eligible = Math.floor(limit) + 1
    while (Math.fround(eligible) <= limit) eligible++
    return eligible / 5000
  }
  space = 1.4
  repack = 0
  rate = -1
  apply = -1
  get copy() {
    return copyEstimate(rates[this.rate])
  }
  get spare() {
    return applies[this.apply] - changeMiBPerSecond
  }
  get drain() {
    return (this.copy.backlog - 16) / this.spare
  }
  migration = 0
  queue = 0
  // Assume 150 ms for drain, barrier, sequence sync and routing, plus
  // the final 16 MiB of decoded changes. Writers queue at the app, not PG.
  get fence() {
    return 0.15 + 16 / applies[this.apply]
  }
  get fenceLabel() {
    return '≈' + (this.fence * 1000).toFixed(2) + ' ms'
  }
  get pending() {
    return Math.ceil(writeTps * this.fence)
  }
  get blueSequence() {
    return 5_000_000_000 + Math.ceil((this.copy.seconds + this.drain) * ordersPerSecond)
  }
  get loss() {
    return Math.max(0, this.pending - this.queue)
  }
  message = ''
  run(job: number, phase: number, op: string, i: number) {
    const fail = (s: string) => {
      this.message = s
      return 'fail' as const
    }
    const pass = (s: string) => {
      this.message = s
      return 'pass' as const
    }
    this.message = ''
    if (job === 0) {
      const w = waits[this.round]
      if (op !== 'respond' || !w || !w.options[i]) return 'skip'
      if (w.answer !== i) return fail(pitfalls[this.round][i])
      this.round++
      if (this.round === 2) return 'cross'
      if (this.round === waits.length)
        return pass(
          'Two heavyweight queues cleared. Three LWLock pressure sources identified. Limiting writing subtransactions reduces pg_subtrans lookups after cache overflow. Rook’s deploy will retry with a lock timeout and backoff.',
        )
      return 'ok'
    }
    if (job === 1 && !phase) {
      if (op === 'factor' && factors[i]) {
        this.factor = i
        return 'ok'
      }
      if (op !== 'tune' || this.factor < 0) return 'skip'
      if (this.trigger < 60)
        return fail(
          'The table qualifies in about 20 seconds, below the drill’s 60-second minimum. Earlier eligibility cannot make a worker available sooner.',
        )
      if (this.trigger > 140)
        return fail(
          this.limit === 100_000_000
            ? 'The cap limits the threshold to 100 million. The estimate must exceed it, far too late for this table.'
            : 'This exceeds the drill’s 140-second limit for eligibility. Worker scheduling may add more delay.',
        )
      return 'cross'
    }
    if (job === 1) {
      if (!this.repack && op === 'space') {
        this.space = repackReserve
        return 'ok'
      }
      if (!this.repack && op === 'run') {
        if (this.space < repackReserve)
          return fail(
            'The exercise requires 2 TiB free for a full-table repack plus 0.6 TiB of headroom for change capture and WAL.',
          )
        this.repack = 1
        return 'ok'
      }
      if (this.repack === 1 && op === 'wait') {
        this.repack = 2
        return 'ok'
      }
      if (this.repack === 2 && op === 'retry') {
        this.repack = 3
        return 'ok'
      }
      if (this.repack >= 2 && op === 'swap') {
        if (this.repack < 3)
          return fail(
            'The report holds AccessShareLock for another 3 seconds. pg_repack retries the ACCESS EXCLUSIVE lock. With --no-kill-backend it can give up if the wait budget runs out.',
          )
        return pass(
          'The yard threshold is ' +
            this.limit.toLocaleString('en-US') +
            '. The modeled pg_repack replayed the tail and swapped under ACCESS EXCLUSIVE. Counts and rebuilt indexes checked. No client was terminated.',
        )
      }
      if (op === 'vacuum')
        return fail(
          'Ordinary VACUUM makes space reusable. It cannot compact scattered holes throughout this table.',
        )
      return 'skip'
    }
    if (!phase) {
      if (op === 'upgrade')
        return fail(
          'An in-place pg_upgrade needs the old cluster stopped. Keep the old writer serving while seeding a separate subscriber.',
        )
      if (op === 'prepare') {
        this.migration = 1
        return 'ok'
      }
      if (this.migration === 1 && op === 'rate' && rates[i]) {
        this.rate = i
        return 'ok'
      }
      if (op !== 'copy' || this.migration !== 1 || this.rate < 0) return 'skip'
      if (this.copy.retained > 8)
        return fail(
          'The conservative WAL estimate exceeds the 8 TiB reserve before the copy completes. Raise throughput within the I/O ceiling.',
        )
      if (rates[this.rate] > 2.5)
        return fail(
          'The source loses its latency budget above 2.5 GiB/s. Reserve capacity for live orders.',
        )
      this.migration = 2
      return 'cross'
    }
    if (this.migration === 2) {
      if (op === 'apply' && applies[i]) {
        this.apply = i
        return 'ok'
      }
      if (op === 'drain' && this.apply >= 0) {
        if (this.spare <= 0)
          return fail('Apply falls behind the incoming change stream. The gap keeps growing.')
        if (this.drain > 24 * 3600)
          return fail('Catch-up would miss the 24-hour window. Improve measured apply capacity.')
        this.migration = 3
        return 'ok'
      }
    }
    if (this.migration === 3) {
      if (op === 'buffer' && writeSlots.includes(i)) {
        this.queue = i
        return 'ok'
      }
      if (op === 'switch')
        return fail(
          'Routing early risks two writers or lost commits. Fence all writers and verify the last committed marker on green.',
        )
      if (op === 'fence' && this.queue) {
        if (this.loss || this.fence > 0.5)
          return fail(
            'Rehearsal rejected. The gateway would lose ' +
              this.loss.toLocaleString('en-US') +
              ' requests. Blue keeps serving.',
          )
        this.migration = 4
        return 'ok'
      }
    }
    if (this.migration === 4 && op === 'switch')
      return fail(
        'PG18 applies the replicated IDs without advancing the local sequence. A stale sequence can reuse an ID.',
      )
    if (this.migration === 4 && op === 'sync') {
      this.migration = 5
      return 'ok'
    }
    if (this.migration === 5 && op === 'switch' && !this.loss)
      return pass(
        'PostgreSQL 18 is the only writer. ' +
          this.pending.toLocaleString('en-US') +
          ' requests queued during a write fence of ' +
          this.fenceLabel +
          '. Zero simulated rejections. Keep Blue fenced. Retire the subscription and slot deliberately. Failback after new writes requires reconciliation.',
      )
    return 'skip'
  }
}
