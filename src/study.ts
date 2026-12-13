import { storageSite } from './shift'
import { Scanner, contentMask } from './scanner'
import { Surge } from './surge'
import { arrivalsDuringMs, leafQueriesPerSecond, orderRate, ordersPerSecond, orderSlots } from './workload'
// The query and catalog fixtures are checked in tools/rehearse.sh. Rates,
// latencies and incident windows are synthetic inputs, never server guarantees.
export const chapters = [
  {
    name: 'The crossing',
    alarm: '18 → 19',
    route: [0, 4],
    messages: [
      `Blue takes ${orderRate} across the city at peak. Use pg_createsubscriber on a matching PG18 standby before upgrading Green to 19.`,
      'Green is running 19 at Standby B. Catch up and rehearse the switch. Check its next sequence value against the orders that arrived.',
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
    alarm: 'REPACK (CONCURRENTLY)',
    route: [storageSite, 0],
    messages: [
      'Take the Query Lane stairs or service lift down to storage. Check REPACK (CONCURRENTLY) against table, space and change limits.',
      'A dump, a vacuum and an old snapshot complicate REPACK (CONCURRENTLY). Rehearse a safe rewrite window at Backend Row.',
    ],
  },
] as const
const fmt = (n: number) => n.toLocaleString('en-US')
export const windows = ['00:00', '00:08', '00:16', '00:24']
export const nodeTypes = ['18 · physical · 7D2', '19 · empty · 94B', '18 · physical · A12']
export class Study {
  dryRun = false
  extensionSwap = false
  finishExtensionSwap() {
    this.extensionSwap = true
    this.step = 2
  }
  // A verified query selected by the player is an alternative to the canned filters.
  manifestVerified = false
  message = ''
  step = 0
  flags = 0
  choice = -1
  rate = 0
  buffer = 0
  sync = false
  inspected = 0
  probes = 0
  cache = ''
  readonly scanner: Scanner
  readonly surge: Surge
  constructor(readonly seed: number) {
    this.scanner = new Scanner(seed, 735 + this.hot)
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
    return arrivalsDuringMs(ordersPerSecond, this.fence)
  }
  get copiedId() {
    return 4_810_251_000 + (this.seed % 999)
  }
  get oldId() {
    // Fixture: one ascending bigint sequence, one call/order, CACHE 1, no gaps.
    // The simulated clone-mode upgrade occupied 10 minutes on Green.
    return this.copiedId + ordersPerSecond * (600 + (this.surge.state === 'won' ? 600 : this.seconds))
  }
  get matchedSpare() {
    return this.targets[this.choice] === nodeTypes[0]
  }
  get reportBeforeSwap() {
    return !!(this.seed & 1)
  }
  get samples() {
    return [61 + this.offset, 21, 17, 7, 6, 0]
  }
  private count(mask: number) {
    return this.samples.reduce((sum, v, i) => sum + ((mask >> i) & 1) * v, 0)
  }
  get coverage() {
    return this.count(this.flags & contentMask)
  }
  get totalContent() {
    return this.count(contentMask)
  }
  get unrelated() {
    return this.count(this.flags & ~contentMask)
  }
  get hot() {
    return (this.seed >> 3) % 3
  }
  // Synthetic replay results for three workloads.
  get layouts() {
    const series = [
      [
        [20, 0],
        [14, 0.08],
        [11, 0.32],
      ],
      [
        [68, 0],
        [23, 0.12],
        [12, 0.48],
      ],
      [
        [82, 0],
        [41, 0.19],
        [18, 0.36],
      ],
    ][(this.seed >> 6) % 3]
    return series.map(([ms, wal], i) => ({ pages: [1, 4, 16][i], ms, wal }))
  }
  get bestLayout() {
    return this.layouts.findIndex((row) => row.ms <= 25 && row.wal <= 0.4)
  }
  get gate() {
    return 10 + (this.seed % 40)
  }
  get priority() {
    const scores = [1.45, 2.8 + this.offset / 10, 1.95]
    const names = ['fares', 'orders', 'passes', 'audit']
    return names.map((_, i) => {
      const id = (i + this.offset) % 4
      return {
        name: names[id],
        detail: ['vacuum · 2 TiB', 'analyze · 6 GiB', 'vacuum · 90 GiB', 'neither · disabled'][id],
        eligible: id !== 3,
        doVacuum: id === 0 || id === 2,
        doAnalyze: id === 1,
        score: id === 3 ? 4.7 : scores[(id + (this.seed >> 4)) % 3],
        index: i,
      }
    })
  }
  get visits() {
    return this.priority
      .filter((t) => t.eligible)
      .sort((a, b) => b.score - a.score)
      .map((t) => t.index)
  }
  get workers() {
    return [0, 1, 2, 4][this.choice] ?? 0
  }
  get duration() {
    // Each eligible index belongs to one process per phase. Include the leader.
    return 40 + 40 * Math.ceil(3 / (1 + Math.min(this.workers, 2)))
  }
  readonly updateRates = [110000, 80000, 26000]
  get mutations() {
    return this.updateRates[this.choice] ?? 0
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
  get delayedQueries() {
    return arrivalsDuringMs(leafQueriesPerSecond, this.queueDelay)
  }
  private messageForSwap() {
    return (
      'REPACK (CONCURRENTLY, ANALYZE) completed. Final lock held ' +
      this.lockHold +
      ' ms after ' +
      this.lockWait +
      ' ms waiting. Total delay ' +
      this.queueDelay +
      ' ms. lock_timeout applies to each lock acquisition and does not bound hold time.'
    )
  }
  private clear() {
    this.step = this.flags = this.rate = this.buffer = this.probes = 0
    this.choice = -1
    this.cache = ''
    this.sync = false
    this.manifestVerified = false
    this.dryRun = false
    this.extensionSwap = false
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
    if (at === 9 && this.step === 2) {
      if (op !== 'report' || ![0, 1, 2].includes(n)) return 'skip' as const
      if (n !== (this.reportBeforeSwap ? 1 : 0))
        return fail(
          this.reportBeforeSwap
            ? 'The old report had no lock on the leaf. It first read the rewritten file under a snapshot that cannot see those tuples. A fresh read confirms the rows survived.'
            : 'The snapshot was taken after the swap. The fresh reader sees all 10,000 rows. A pre-rewrite snapshot could have seen none.',
        )
      return pass(
        (this.extensionSwap ? 'Extension swap completed in the simulated window.' : this.messageForSwap()) +
          ' In the separate test, a pre-rewrite snapshot could see an empty table. A fresh check found 10,000 rows.',
      )
    }
    if (op === 'select' && n >= 0 && n < [3, 0, 0, 3, 0, 0, 4, 4, 3, 4][at]) {
      if (at === 0) {
        this.dryRun = false
        if (!this.step) this.inspected |= 1 << n
      }
      this.choice = n
      return ok()
    }
    if (op === 'toggle' && n >= 0 && n < [3, 0, 6, 0, 0, 3, 0, 0, 3, 2][at]) {
      if (at === 0 && !this.step) this.dryRun = false
      if (at === 5) this.choice = -1 // Require EXPLAIN after changing the test schema.
      this.flags ^= 1 << n
      return ok()
    }
    switch (at) {
      case 0:
        if (!this.step && op === 'preflight' && this.matchedSpare && this.flags & 1) {
          this.dryRun = true
          return ok()
        }
        if (!this.step && op === 'convert' && this.choice >= 0 && [18, 19].includes(n)) {
          if (!this.matchedSpare)
            return fail(
              'The source system ID is 7D2. Use an existing physical standby of that source. An unrelated cluster cannot supply the initial rows.',
            )
          if (n !== 18)
            return fail(
              'The publisher, standby and pg_createsubscriber binary must all be the same major version. Convert on 18 first.',
            )
          if (!(this.flags & 1))
            return fail(
              'Schema changes do not ride the logical stream. Get a DDL freeze before conversion.',
            )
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
              'Stage matching extension binaries. Check replication origins and their capacity on 19. pg_upgrade accepts subscription tables in state i (initialize) or r (ready). This drill requires r for all tables. Green is already stopped.',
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
        if (this.step === 1 && op === 'queue' && orderSlots.includes(n)) {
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
            'The subscription is disabled. Even while enabled, REFRESH SEQUENCES needs a PG19+ publisher and sequences known to the subscription. Blue is on 18. Sequence changes are not a continuous stream.',
          )
        if (this.step === 2 && op === 'sync') {
          this.sync = true
          return ok()
        }
        if (this.step === 2 && op === 'route') {
          if (!this.sync)
            return fail(
              'The row arrived but its sequence advance did not. The next green ticket would reuse ID ' +
                fmt(this.copiedId + 1) +
                '. Transfer the sequence state while writes are fenced.',
            )
          return pass(
            'Green is the only writer. ' +
              fmt(this.queued) +
              ' queued requests drained after a ' +
              this.fence +
              ' ms write pause. No simulated rejections. Blue stays fenced. Apply is stopped after the marker. Retire the old subscription and slot deliberately. Once green accepts writes, failback needs a reverse data path.',
          )
        }
        break
      case 2:
        if (op === 'wire') {
          if (this.flags & 4)
            return fail(
              'BufferCleanup tracks waits for other pins to drain. It replaces BufferPin. Keep that separate from the three content lock modes.',
            )
          if (this.flags & 16)
            return fail(
              'BufferMapping is still an LWLock. It protects the mapping between disk blocks and shared buffers.',
            )
          if (this.flags & 32)
            return fail(
              'BufferContent is the retired event. Replace the old rule even though it has zero hits.',
            )
          if (this.flags !== contentMask)
            return fail(
              'Missing a content mode. Listen for shared, exclusive and share-exclusive requests in the Buffer group.',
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
          this.cache =
            this.probes === 7
              ? 'Replay complete. Compare the three runs.'
              : 'Benchmark the remaining layouts for free.'
          return 'ok' as const
        }
        if (this.step && op === 'deploy' && this.probes === 7 && this.choice >= 0) {
          const picked = this.layouts[this.choice]
          if (picked.ms > 25)
            return fail(
              'Requests still queue on that layout. Try spreading the independent counter writes across more pages.',
            )
          if (picked.wal > 0.4)
            return fail(
              'The latency fits, but this replay exceeded the extra WAL budget. Measure both on the target workload.',
            )
          if (this.choice !== this.bestLayout)
            return fail(
              'A smaller layout already meets both budgets. Spare the extra reads needed to total the counters.',
            )
          return pass(
            'The gates now meet both budgets at ' +
              picked.ms +
              ' ms p99. Summing the counters reads ' +
              picked.pages +
              (picked.pages === 1 ? ' page. ' : ' pages. ') +
              'The new wait events tell you which mode waited. They cannot identify a relation by themselves.',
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
                ? '0 rows · the list contains only NULL. Every comparison is unknown.'
                : '9,999 rows · one blocked ticket, one unknown ignored'
          return 'ok' as const
        }
        if (op === 'release' && this.manifestVerified) return cross()
        if (op === 'release' && this.choice >= 0) {
          if (!(this.probes & 1)) return 'skip' as const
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
          if (!(this.probes & 1) || !this.flags) return 'skip' as const
          if (this.flags !== 2)
            return fail(
              'Choose the smallest change that permits the anti join. Statistics and an ordinary index cannot exclude future NULLs.',
            )
          return pass(
            'Both keys are provably non-null. PostgreSQL 19 can turn this NOT IN into an anti join. The exact plan depends on costs. SET NOT NULL takes ACCESS EXCLUSIVE. An existing validated CHECK proving the column cannot be NULL can spare the scan.',
          )
        }
        break
      case 6:
        if (op === 'dispatch' && this.choice >= 0) {
          if (!this.priority[this.choice].eligible)
            return fail(
              'The score is high but this table is ineligible. Check do_vacuum and do_analyze first.',
            )
          if (this.choice !== this.visits[this.step])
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
          if (this.workers > 2)
            return fail(
              'A cap of four breaks the city’s two-helper policy. This replay uses only two helpers even at that cap because the leader handles one of the three eligible indexes.',
            )
          if (this.duration > 90)
            return fail(
              'The index work takes too long with fewer than two helpers. Each process handles one index per round. The 40 s heap scan stays serial.',
            )
          return pass(
            'The leader and two helpers handle three indexes. The cap defaults to zero per autovacuum worker. Eligible indexes and max_parallel_workers can further limit help. Parallel workers share the cost budget. Wraparound protection can override disabled autovacuum.',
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
              'This estimate exceeds the roughly 104 million concurrently updated or deleted rows the rewrite can track. maintenance_work_mem does not bound that tracking memory.',
            )
          if ((this.changes * 512) / 2 ** 30 + 480 > 510)
            return fail(
              'The change spool exceeds the 30 GiB left after the replacement files. The replacement heap and indexes need their own space too.',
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
                fmt(this.delayedQueries) +
                ' queries delayed'
          if (this.conflict === 0)
            return fail(
              'The wraparound worker holds SHARE UPDATE EXCLUSIVE and will not yield. A short lock_timeout expires at launch. Dispatch requires a clear launch window even with unlimited wait.',
            )
          if (this.rate && this.rate < this.lockWait)
            return fail(
              'lock_timeout expired. The native rewrite aborts, including all the work before catch-up. Retry from the beginning in a better window.',
            )
          if (this.queueDelay > 250)
            return fail(
              'The queued ACCESS EXCLUSIVE request stalls later readers behind the dump. A zero lock_timeout disables the lock timer. The dump alone delayed the swap by a minute.',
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
          this.step = 2
          this.cache = this.messageForSwap()
          return 'ok' as const
        }
    }
    return 'skip' as const
  }
}
