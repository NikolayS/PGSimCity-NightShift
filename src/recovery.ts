import { Study, chapters } from './study'
import { createBus } from '../upstream/src/core/bus'
import { createSim } from '../upstream/src/sim/model'
import { Operations, rushJobs } from './operations'
import { sites, storageSite } from './shift'

// Only the restore drill exists in PGSimCity. The other two cases are small,
// self-contained evidence models. No database, shell or user SQL is involved.
export const jobs = [
  {
    name: 'False green',
    alarm: 'Backup integrity',
    route: [0, 6],
    messages: [
      'The ticket office lost its disk. Two backup copies passed spot checks. Find the damaged copy before dispatch reopens.',
      'Bring the verified copy to the archive store. Prove it can replay WAL to the requested time.',
    ],
  },
  {
    name: 'The last checkpoint',
    alarm: 'pg_resetwal',
    route: [3, 2],
    messages: [
      'A separate ferry kiosk cannot start. The WAL is damaged. Find a safe way to extract its last receipts.',
      'The reset copy started in isolation. Take the export to the Query Lab and reconcile the receipts.',
    ],
  },
  {
    name: 'Ghost passengers',
    alarm: 'pg_surgery',
    route: [storageSite, 0],
    messages: [
      'Two rows prevent export of a separate passenger list. Inspect the damaged heap page in the Data Directory, 52 m below Query Lane.',
      'Take the salvaged rows to Backend Row. Reconstruct the missing booking and check the new table.',
    ],
  },
] as const

type Level = 'cluster' | 'verified'
export function restoreDrill(damaged: boolean, level: Level) {
  // Replay each test from the same starting point. Vary only the object fault
  // and level of validation, as in upstream's disaster-recovery tests.
  const sim = createSim(createBus(), { scheduledBackups: false, maxStep: 1 / 15 })
  const dr = sim.state.disasterRecovery
  function until(done: () => boolean) {
    for (let i = 0; i < 3600; i++) {
      if (done()) return
      sim.update(1 / 15)
    }
    throw Error('Restore drill exceeded four model minutes')
  }
  sim.setKnob('tps', 1200)
  sim.setKnob('writeRatio', 0.75)
  sim.setKnob('restoreDrillFault', damaged ? 'corrupt_object' : 'none')
  if (!sim.startBaseBackup()) throw Error('Cannot start base backup')
  until(() => dr.backup.status === 'idle')
  for (let i = 0; i < 18 * 15; i++) sim.update(1 / 15)
  until(() => dr.archive.archivedThroughTime >= sim.state.t - 2)
  if (!sim.startRestoreDrill(level, 2)) throw Error('Cannot start restore drill')
  const d = dr.drill
  until(() => d.status === 'passed' || d.status === 'failed')
  return {
    pass: d.status === 'passed',
    reason: d.failureReason,
    manifest: d.manifestDigest,
    object: d.restoredDigest,
    bytes: d.checksumBytesRead,
    wal: dr.restore.walBytesReplayed,
    lsn: dr.restore.targetRecordLsn,
    target: d.targetTime,
    seconds: d.measuredRestoreToTargetSec,
  }
}

type Report = ReturnType<typeof restoreDrill>
type Invoice = { id: number; cents: number }
type Booking = { id: number; seat: string }
type Tuple = Booking & { damage: 'none' | 'visibility' | 'payload'; state: 'used' | 'frozen' | 'dead' }
export const tools = [
  { label: 'Original', version: 18, copy: false },
  { label: 'Clone A', version: 17, copy: true },
  { label: 'Clone B', version: 18, copy: true },
]
export function reconciled<T extends Invoice | Booking>(rows: T[], book: T[]) {
  const value = (row: T) => ('cents' in row ? row.cents : row.seat)
  const expected = new Map(book.map((row) => [row.id, value(row)]))
  return (
    expected.size === book.length &&
    rows.length === book.length &&
    rows.every((row) => expected.get(row.id) === value(row) && expected.delete(row.id))
  )
}

export class Recovery {
  ops = new Operations()
  study: Study
  seconds = 0
  misses = 0
  phase = 0
  recovered = false
  outcome = ''
  error = ''
  inspected = false
  reports: { smoke?: Report; verified?: Report }[] = [{}, {}]
  chosen = -1
  host = -1
  reviewed = false
  reset = false
  exported = false
  imported = false
  selected = -1
  readonly receipts: Invoice[]
  rows: Invoice[] = []
  readonly manifest: Booking[]
  extracted: Booking[] = []
  readonly block: number
  page: Tuple[] = []
  spoiled = false
  discarded = 0
  shielded = false
  freePreview = false
  constructor(
    public index = 0,
    readonly seed = Math.floor(Math.random() * 65536),
    readonly rush = false,
    readonly pg19 = false,
    readonly single = false,
  ) {
    this.study = new Study(seed)
    this.receipts = Array.from({ length: 4 }, (_, i) => ({
      id: 7100 + (seed % 90) + i,
      cents: 1500 + ((seed * 3 + 7 * i) % 31) * 125,
    }))
    this.manifest = Array.from({ length: 6 }, (_, i) => ({
      id: 4200 + (seed % 112) + i,
      seat: 11 + (seed % 20) + 'ABCDEF'[i],
    }))
    this.block = 24 + (seed % 73)
    this.clonePage()
  }
  get list() {
    return this.pg19 ? chapters : this.rush ? rushJobs : jobs
  }
  get current() {
    return this.list[this.index]
  }
  get alarm() {
    return this.current.alarm
  }
  get targetId() {
    return this.current.route[this.phase]
  }
  get target() {
    return sites[this.targetId]
  }
  get dispatch() {
    return this.current.messages[this.phase]
  }
  get count() {
    return (this.single ? 0 : this.index) + Number(this.recovered)
  }
  get score() {
    return Math.max(0, this.count * 200 + (this.phase && !this.recovered ? 75 : 0) - this.misses * 25)
  }
  get done() {
    return this.index >= this.list.length
  }
  get needSample() {
    return false
  }
  get damaged() {
    return this.seed % 2
  }
  get activeCopy() {
    return this.chosen === 0 ? 'A' : 'B'
  }

  get ready() {
    return (
      !this.spoiled &&
      this.page.every((t) =>
        t.damage === 'payload'
          ? t.state === 'dead'
          : t.damage === 'visibility'
            ? t.state === 'frozen'
            : t.state === 'used',
      )
    )
  }
  private clonePage() {
    const frozen = (this.seed >> 1) % 6,
      dead = (frozen + 1 + ((this.seed >> 4) % 5)) % 6
    this.page = this.manifest.map((booking, i) => ({
      ...booking,
      seat: i === dead ? '' : booking.seat,
      damage: i === frozen ? 'visibility' : i === dead ? 'payload' : 'none',
      state: 'used',
    }))
    this.selected = -1
    this.spoiled = false
  }
  private fail(reason: string) {
    this.misses++
    this.error = reason
    return false
  }
  private cross() {
    this.phase = 1
    this.selected = -1
    return true
  }
  private pass(result: string) {
    this.recovered = true
    this.outcome = result
    return true
  }
  advance() {
    if (!this.recovered) return
    this.index++
    this.phase = 0
    this.recovered = false
    this.selected = -1
    this.error = this.outcome = ''
  }
  // Every state change is gated by evidence, including keyboard and retry paths.
  act(action: string, n = -1): boolean {
    if (this.done || this.recovered || !Number.isInteger(n)) return false
    this.error = ''
    this.freePreview = false
    if (this.rush || this.pg19) {
      const engine = this.pg19 ? this.study : this.ops
      const result = engine.run(this.index, this.phase, action, n)
      if (result === 'fail') return this.fail(engine.message)
      if (result === 'pass') return this.pass(engine.message)
      if (result === 'cross') return this.cross()
      return result === 'ok'
    }
    if (this.index === 0) return this.archive(action, n)
    if (this.index === 1) return this.wal(action, n)
    return this.surgery(action, n)
  }
  private archive(action: string, n: number) {
    if (!this.phase) {
      const copy = this.reports[n]
      if (!copy) return false
      if (action === 'smoke' && !copy.smoke) {
        copy.smoke = restoreDrill(n === this.damaged, 'cluster')
        return true
      }
      if (action === 'verify' && copy.smoke && !copy.verified) {
        copy.verified = restoreDrill(n === this.damaged, 'verified')
        return true
      }
      if (action !== 'take' || !this.reports.every((r) => r.verified && r.smoke?.pass)) return false
      if (!copy.verified?.pass || copy.verified.object !== copy.verified.manifest)
        return this.fail('That copy yielded rows but its digest differs from the manifest. Quarantine it.')
      this.chosen = n
      return this.cross()
    }
    if (action === 'reset')
      return this.fail(
        'A valid base backup and WAL are available. A reset would throw away recovery information.',
      )
    if (action === 'trust')
      return this.fail(
        'Matching file checksums cannot establish that recovery can reach the requested time.',
      )
    if (action !== 'replay') return false
    const expected = this.reports[this.chosen].verified!
    const check = restoreDrill(this.chosen === this.damaged, 'verified')
    if (
      !check.pass ||
      !check.bytes ||
      check.object !== expected.manifest ||
      !check.lsn ||
      !check.wal ||
      check.lsn !== expected.lsn ||
      check.target !== expected.target
    )
      return this.fail('No verified replay to the target. Keep traffic fenced.')
    return this.pass(
      'Copy ' +
        this.activeCopy +
        ' reached the target in ' +
        check.seconds.toFixed(1) +
        ' model seconds. ' +
        (check.wal / 1048576).toFixed(1) +
        ' MiB of WAL replayed. The digest, cutoff record and row samples checked out. Keep the other copy quarantined and verify actual orders before reopening.',
    )
  }
  private wal(action: string, n: number) {
    if (!this.phase) {
      if (this.reset) {
        if (action === 'open')
          return this.fail(
            'Startup only proves that the clone can start. A partial transaction can leave incorrect data.',
          )
        if (action === 'patch')
          return this.fail(
            'Writes before export risk further damage. Preserve the reset copy and extract the data immediately.',
          )
        if (action === 'dump' && !this.exported) {
          this.exported = true
          return this.cross()
        }
        return false
      }
      if (action === 'restore') {
        this.inspected = true
        return true
      }
      if (!this.inspected) return false
      if (action === 'host' && tools[n]) {
        this.host = n
        this.reviewed = false
        return true
      }
      const host = tools[this.host]
      if (!host) return false
      if (action === 'dry') {
        if (!host.copy || host.version !== 18) {
          this.freePreview = true
          this.error = !host.copy
            ? 'The original is sealed as evidence. Rehearse the entire procedure on an isolated copy.'
            : 'pg_resetwal must match the cluster’s major version. This PG18 copy needs the PG18 utility.'
          return false
        }
        this.reviewed = true
        return true
      }
      if (action === 'reset') {
        if (!host.copy || host.version !== 18 || !this.reviewed)
          return this.fail('No reviewed dry run for this offline copy. Nothing changed.')
        this.reset = true
        return true
      }
      return false
    }
    if (action === 'rebuild' && this.exported && !this.imported) {
      this.imported = true
      // One order has a partial change. A count alone still matches.
      this.rows = this.receipts.map((r, i) => ({
        ...r,
        cents: r.cents + (i === (this.seed >> 2) % 4 ? 375 : 0),
      }))
      return true
    }
    if (!this.imported) return false
    if (action === 'receipt' && this.receipts[n]) {
      this.selected = n
      return true
    }
    if (action === 'audit' && this.receipts[this.selected]) {
      const next = this.rows.slice()
      next[this.selected] = { ...this.receipts[this.selected] }
      if (!reconciled(next, this.receipts))
        return this.fail(
          'The ticket count matches, but an amount still differs. Compare each receipt with the signed journal.',
        )
      this.rows = next
      return this.pass(
        'The new cluster matches all four signed receipts by ID and amount. The original is sealed and the reset clone stays offline. A real salvage still needs a full consistency audit.',
      )
    }
    return false
  }
  private surgery(action: string, n: number) {
    if (!this.phase) {
      if (this.spoiled) {
        if (action !== 'discard') return false
        this.clonePage()
        this.discarded++
        return true
      }
      if (action === 'slot' && this.page[n]?.state === 'used') {
        this.selected = n
        return true
      }
      if (action === 'extract' && this.ready) {
        this.extracted = this.page.filter((t) => t.state !== 'dead').map(({ id, seat }) => ({ id, seat }))
        return this.cross()
      }
      const row = this.page[this.selected]
      if (!row || row.state !== 'used' || !['freeze', 'kill'].includes(action)) return false
      // Model the blind write first, then check its consequence. These operations
      // do not inspect the payload or undo themselves on an incorrect selection.
      row.state = action === 'freeze' ? 'frozen' : 'dead'
      this.selected = -1
      if (
        (row.state === 'dead' && row.damage === 'payload') ||
        (row.state === 'frozen' && row.damage === 'visibility')
      )
        return true
      this.spoiled = true
      return this.fail(
        row.state === 'dead'
          ? 'You discarded a recoverable booking. Its index entry can now disagree with the heap.'
          : 'Freezing blindly changes visibility. It cannot repair damaged bytes and can expose unsafe data.',
      )
    }
    if (action === 'index')
      return this.fail(
        'A fresh index cannot recover a discarded booking. Reconcile the extracted rows against the independent manifest.',
      )
    if (action === 'booking' && this.manifest[n]) {
      this.selected = n
      return true
    }
    if (action !== 'validate' || !this.manifest[this.selected]) return false
    if (!reconciled([...this.extracted, this.manifest[this.selected]], this.manifest))
      return this.fail('The booking IDs must be unique and each seat must match the signed manifest.')
    return this.pass(
      'Six unique booking IDs and seats match the signed manifest in a fresh table with a new primary key. Freezing exposed one booking. The signed manifest supplied the other, corroborated by the surviving ticket. Keep the operated clone offline.',
    )
  }
}
