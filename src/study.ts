import { Surge } from './surge'
// The query and catalog fixtures are checked in tools/rehearse.sh. Rates,
// latencies and incident windows are synthetic inputs, never server guarantees.
export const chapters = [
  {
    name: 'The crossing',
    alarm: '18 → 19',
    route: [0, 4],
    messages: [
      'The city runs on PostgreSQL 18. Turn a spare standby into a subscriber and upgrade it while 45,000 orders arrive every second.',
      'Standby B is running 19. Catch up and rehearse the switch. Watch the last order number.',
    ],
  },
  {
    name: 'A silent pager',
    alarm: 'Buffer waits',
    route: [2, 5],
    messages: [
      'Latency tripled after the upgrade. The old BufferContent alarm shows zero. Rewire it using samples from the Query Lab.',
      'Trace the hottest buffer at the west end of Backend Row. Replay the rush without overwhelming the disks.',
    ],
  },
  {
    name: 'The empty train',
    alarm: 'NOT IN',
    route: [6, 2],
    messages: [
      'Ten thousand tickets sold. Nobody on the platform. Test the passenger gate against the exclusion list in the archive.',
      'Take the clean manifest to the Query Lab. Test which schema lets PostgreSQL 19 prove the exclusion safe for an anti join.',
    ],
  },
  {
    name: 'The night crew',
    alarm: 'Autovacuum',
    route: [1, 3],
    messages: [
      'One worker is available. Predict its next two targets from the new autovacuum scores. Rook wants the largest table first.',
      'Index cleanup is holding the yard. Try parallel autovacuum on a test copy before the archive fills up.',
    ],
  },
  {
    name: 'The last swap',
    alarm: 'REPACK',
    route: [1, 0],
    messages: [
      'Reclaim disk before the morning trains arrive. Check the native REPACK job against table, space and change limits.',
      'A dump, a vacuum and a stale snapshot threaten the swap. Rehearse a safe rewrite window at Backend Row.',
    ],
  },
] as const
const fmt = (n: number) => n.toLocaleString('en-US')
export const filters = [
  'BufferExclusive',
  'BufferShared',
  'BufferCleanup',
  'BufferShareExclusive',
  'BufferMapping',
  'BufferContent',
]
export const windows = ['00:00', '00:08', '00:16', '00:24']
export const nodeTypes = ['18 · physical · 7D2', '19 · empty · 94B', '18 · physical · A12']
export class Study {
  message = ''
  step = 0
  flags = 0
  choice = -1
  rate = 0
  buffer = 0
  sync = false
  probes = 0
  cache = ''
  readonly surge: Surge
  constructor(readonly seed: number) {
    this.surge = new Surge(seed, this.lag, this.tail)
  }
  get offset() {
    return this.seed % 3
  }
  get targets() {
    return nodeTypes.map((_, i) => nodeTypes[(i + this.offset) % 3])
  }
  get lag() {
    return 48 + (this.seed % 49)
  }
  get tail() {
    return [16, 32, 48][this.offset]
  }
  get seconds() {
    return this.rate <= 180 ? Infinity : Math.ceil((this.lag * 1024 - this.tail) / (this.rate - 180))
  }
  get fence() {
    return Math.ceil(150 + (1000 * this.tail) / this.rate)
  }
  get queued() {
    return this.fence * 45
  }
  get oldId() {
    return 810251 + (this.seed % 999)
  }
  get samples() {
    return [61 + this.offset, 21, 17, 7, 6, 0]
  }
  get coverage() {
    return this.samples.reduce((sum, v, i) => sum + ((this.flags >> i) & 1) * v, 0)
  }
  get hot() {
    return (this.seed >> 3) % 3
  }
  get lanes() {
    return [1, 4, 16][this.choice] ?? 1
  }
  get latency() {
    return 7 + Math.ceil((45 + (this.seed % 22)) / this.lanes)
  }
  get gate() {
    return 10 + (this.seed % 40)
  }
  get priority() {
    const scores = [1.45, 2.8 + this.offset / 10, 1.95, 4.7]
    return scores.map((_, i) => scores[(i + this.offset) % 4])
  }
  get workers() {
    return [0, 1, 2, 4][this.choice] ?? 0
  }
  get duration() {
    return 40 + Math.ceil(120 / (1 + Math.min(this.workers, 2)))
  }
  get mutations() {
    return [110000, 80000, 26000][this.choice] ?? 0
  }
  get changes() {
    return this.mutations * 1200
  }
  get runAt() {
    return (this.seed >> 4) % 4
  }
  get schedule() {
    return windows.map((_, i) => (i + this.runAt) % 4)
  }
  get conflict() {
    return this.schedule[this.choice]
  }
  get lockWait() {
    return [1800, 60000, 5, 45][this.conflict]
  }
  get lockHold() {
    return 80 + Math.ceil(this.lockWait * 0.25)
  }
  get queueDelay() {
    return (
      Math.min(this.lockWait, this.rate || Infinity) +
      (this.rate && this.rate < this.lockWait ? 0 : this.lockHold)
    )
  }
  private clear() {
    this.step = this.flags = this.rate = this.buffer = this.probes = 0
    this.choice = -1
    this.cache = ''
    this.sync = false
  }
  run(job: number, phase: number, op: string, n: number) {
    const fail = (msg: string) => {
      this.message = msg
      return 'fail' as const
    }
    const pass = (msg: string) => {
      this.clear()
      this.message = msg
      return 'pass' as const
    }
    const cross = () => {
      this.clear()
      return 'cross' as const
    }
    const ok = () => {
      this.cache = ''
      return 'ok' as const
    }
    const at = job * 2 + phase
    if (op === 'select' && n >= 0 && n < [3, 0, 0, 3, 0, 0, 4, 4, 3, 4][at]) {
      this.choice = n
      return ok()
    }
    if (op === 'toggle' && n >= 0 && n < [3, 0, 6, 0, 0, 3, 0, 0, 3, 2][at]) {
      this.flags ^= 1 << n
      return ok()
    }
    switch (at) {
      case 0:
        if (!this.step && op === 'convert' && this.choice >= 0 && [18, 19].includes(n)) {
          if (this.targets[this.choice] !== nodeTypes[0])
            return fail(
              'The source system ID is 7D2. Use an existing physical standby of that source. An unrelated cluster cannot supply the initial rows.',
            )
          if (n !== 18)
            return fail(
              'The publisher, standby and pg_createsubscriber binary must all be the same major version. Convert on 18 first.',
            )
          if (!(this.flags & 1))
            return fail('Schema changes do not ride the logical stream. Get a DDL freeze before conversion.')
          this.step = 1
          this.flags = 0
          return ok()
        }
        if (this.step && op === 'upgrade') {
          if (this.flags & 1)
            return fail(
              'io_workers was removed in 19. With io_method = worker, PostgreSQL adapts the worker count.',
            )
          if ((this.flags & 6) !== 6)
            return fail(
              'Install compatible extension binaries and verify replication origins and ready subscription tables before upgrading the stopped subscriber.',
            )
          return cross()
        }
        break
      case 1:
        if (!this.step && op === 'acceptRun' && this.surge.state === 'won') {
          // The reserve has expired. Use normal throughput for the fence estimate.
          this.rate = this.surge.apply
          this.step = 1
          return ok()
        }
        if (!this.step && op === 'rate' && [160, 240, 360].includes(n)) {
          this.rate = n
          return ok()
        }
        if (!this.step && op === 'apply' && this.rate) {
          if (this.seconds > 600)
            return fail(
              'Catch-up exceeds ten minutes. Subtract incoming change rate from measured apply rate before dividing the backlog.',
            )
          this.step = 1
          return ok()
        }
        if (this.step === 1 && op === 'queue' && [6000, 10000, 15000].includes(n)) {
          this.buffer = n
          return ok()
        }
        if (this.step === 1 && op === 'fence' && this.buffer) {
          if (this.buffer < this.queued)
            return fail(
              fmt(this.queued - this.buffer) +
                ' requests would overflow. Aborted before fencing. The original writer stays live.',
            )
          this.step = 2
          return ok()
        }
        if (this.step === 2 && op === 'refresh')
          return fail(
            'REFRESH SEQUENCES needs a PostgreSQL 19+ publisher and sequences already known to the subscription. Blue is still 18. Sequence changes are not a continuous stream.',
          )
        if (this.step === 2 && op === 'sync') {
          this.sync = true
          return ok()
        }
        if (this.step === 2 && op === 'route') {
          if (!this.sync)
            return fail(
              'A replicated ID is not a replicated sequence advance. Green would reuse an existing ID.',
            )
          return pass(
            'Green is the only writer. ' +
              fmt(this.queued) +
              ' queued requests drained after a ' +
              this.fence +
              ' ms write pause. No simulated rejections. Keep blue fenced. After the first green write, reversal needs a new data path.',
          )
        }
        break
      case 2:
        if (op === 'wire') {
          if (this.flags !== 11)
            return fail(
              'Capture all three content lock modes under Buffer. BufferCleanup replaced BufferPin and measures a different wait. BufferMapping remains an LWLock.',
            )
          return cross()
        }
        break
      case 3:
        if (!this.step && op === 'trace' && this.choice >= 0) {
          if (this.choice !== this.hot)
            return fail(
              'Match the block with repeated exclusive requests. A high read count alone does not prove a write hotspot.',
            )
          this.step = 1
          this.choice = -1
          return ok()
        }
        if (this.step && op === 'test' && this.choice >= 0) {
          this.probes |= 1 << this.choice
          this.cache = this.latency + ' ms p99 · ' + this.lanes * 2 + ' MiB/s extra WAL'
          return 'ok' as const
        }
        if (this.step && op === 'deploy' && this.probes & (1 << this.choice)) {
          if (this.latency > 25 || this.lanes * 2 > 16)
            return fail(
              'This layout exceeds the p99 or WAL budget. Spread independent writes across enough pages without over-partitioning.',
            )
          return pass(
            'The gate handles independent counters on four pages. The replay meets both limits. The new wait events tell you which mode waited. They cannot identify a relation by themselves.',
          )
        }
        break
      case 4:
        if (op === 'query' && n >= 0 && n <= 2) {
          this.probes |= 1 << n
          this.choice = n
          this.cache =
            n === 0
              ? '0 rows · a NULL poisoned the unmatched comparisons'
              : n === 1
                ? '10,000 rows · the blocked ticket was admitted'
                : '9,999 rows · one blocked ticket, one unknown ignored'
          return 'ok' as const
        }
        if (op === 'release' && this.choice >= 0) {
          if (this.choice !== 2)
            return fail('Preserve the known exclusion. An unknown ID carries no ban under this policy.')
          return cross()
        }
        break
      case 5:
        if (op === 'explain') {
          this.probes |= 1 << this.flags
          this.choice = this.flags
          this.cache =
            this.flags & 2
              ? 'Hash Anti Join · orders.id = blocked.id'
              : 'Seq Scan · Filter NOT (ANY … hashed SubPlan)'
          return 'ok' as const
        }
        if (op === 'plan' && this.flags === this.choice) {
          if (!(this.probes & 1))
            return fail(
              'Record the nullable baseline first. The optimizer needs proof, not just clean values.',
            )
          if (this.flags !== 2)
            return fail(
              'Choose the smallest change that permits the anti join. Statistics and an ordinary index cannot exclude future NULLs.',
            )
          return pass(
            'Both keys are provably non-null. PostgreSQL 19 can turn eligible NOT IN predicates into anti joins. The exact plan remains cost-dependent. The quarantine now keeps unknown IDs out of the constrained table.',
          )
        }
        break
      case 6:
        if (op === 'dispatch' && this.choice >= 0) {
          const rank = (this.choice + this.offset) % 4
          if (rank === 3)
            return fail(
              'The score is high but this table is ineligible. Check do_vacuum and do_analyze first.',
            )
          if (rank !== 1 + this.step)
            return fail(
              'Sort eligible work by score, highest first. Score is the maximum of the weighted components. Size alone is misleading.',
            )
          if (this.step) return cross()
          this.step = 1
          this.choice = -1
          return ok()
        }
        break
      case 7:
        if (op === 'bench' && this.choice >= 0) {
          this.probes |= 1 << this.choice
          this.cache =
            'Heap 40 s · index phases ' + (this.duration - 40) + ' s · total ' + this.duration + ' s'
          return 'ok' as const
        }
        if (op === 'allocate' && this.choice >= 0 && this.probes & (1 << this.choice)) {
          if (this.duration > 90 || this.workers > 2)
            return fail(
              'The heap scan stays serial. Budget the available workers for index vacuum and cleanup. Leave the reserved workers for queries.',
            )
          return pass(
            'Two parallel workers fit this replay. autovacuum_max_parallel_workers defaults to zero. The cap applies per worker and is also subject to the global pool, eligible indexes and available processes.',
          )
        }
        break
      case 8:
        if (op === 'build' && this.choice >= 0) {
          if (!(this.flags & 1))
            return fail(
              'The partitioned parent cannot be repacked concurrently. Target the logged heap leaf with its own eligible key and valid indexes.',
            )
          if (!(this.flags & 2))
            return fail(
              'REPACK (CONCURRENTLY) cannot run inside a transaction block. Use a standalone command.',
            )
          if (this.flags & 4)
            return fail(
              'The selected plan sorts another heap-sized file. It will not fit. No physical ordering is required.',
            )
          if (this.changes > 104_000_000)
            return fail(
              'More than about 104 million concurrent updates and deletes can fail this rewrite. maintenance_work_mem does not bound that tracking memory.',
            )
          if ((this.changes * 512) / 2 ** 30 + 480 > 510)
            return fail(
              'The change spool alone breaks the reserve. The replacement heap and indexes need their own space too.',
            )
          return cross()
        }
        break
      case 9:
        if (op === 'timeout' && [0, 30, 150].includes(n)) {
          this.rate = n
          this.step = 1
          return ok()
        }
        if (op === 'rehearse' && this.step && this.choice >= 0) {
          this.cache =
            this.conflict === 0
              ? 'Launch · ShareUpdateExclusive unavailable'
              : 'catch-up · ' +
                this.lockWait +
                ' ms lock wait forecast · ' +
                Math.ceil(this.queueDelay * 45) +
                ' arrivals delayed'
          if (this.conflict === 0)
            return fail(
              'Autovacuum holds ShareUpdateExclusive at launch. A short lock timeout can fire before the 1 s deadlock check. This worker is preventing wraparound and will not yield. Dispatch requires a clear launch window.',
            )
          if (this.rate && this.rate < this.lockWait)
            return fail(
              'lock_timeout expired. The native rewrite aborts, including all the work before catch-up. Retry from the beginning in a better window.',
            )
          if (this.queueDelay > 250)
            return fail(
              'Queued ACCESS EXCLUSIVE blocks later readers behind the dump. lock_timeout = 0 means unlimited waiting. A minute of traffic just piled up.',
            )
          if (!this.rate)
            return fail(
              'The rehearsal fit, but dispatch requires a bounded lock wait for the live attempt. A late report could otherwise stall the city.',
            )
          if (this.conflict === 2 && !(this.flags & 1))
            return fail(
              'The reporting snapshot predates the rewrite and has not accessed the table. Its first read after the swap may see an empty table. Coordinate a fresh transaction.',
            )
          if (!(this.flags & 2))
            return fail(
              'A concurrent schema change can fail the rewrite. Hold the scheduled DDL until completion.',
            )
          return pass(
            'REPACK (CONCURRENTLY, ANALYZE) completed. Final lock held ' +
              this.lockHold +
              ' ms after ' +
              this.lockWait +
              ' ms waiting. Total delay ' +
              this.queueDelay +
              ' ms. lock_timeout limits acquisition, not time holding a lock. The fresh report and indexes check out.',
          )
        }
    }
    return 'skip' as const
  }
}
