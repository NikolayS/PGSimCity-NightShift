import { Pressure } from './pressure'
import type { Difficulty } from './difficulty'
import type { Campaign } from './dialogue'
import { Recovery } from './recovery'
import { Shift } from './shift'

type Run = Recovery | Shift
// The opening lesson is a sandbox. Later budgets cover both stops together.
const budgets = {
  pg19: [0, 4, 3, 2, 2],
  rush: [4, 3, 2],
  recovery: [4, 3, 2],
  classic: [4, 4, 3, 3, 2],
} satisfies Record<Campaign, number[]>

export function allowance(key: Campaign, index: number, level: Difficulty = 'medium') {
  if (level === 'easy') return 0
  if (level === 'hard') return budgets[key][index] === 2 ? 1 : 2
  return budgets[key][index]
}
export const deadline = (key: Campaign, index: number) =>
  key === 'pg19' ? [240, 180, 180, 150, 180][index] : key === 'classic' ? 105 : 180
export const countdown = (seconds: number) =>
  Math.floor(Math.ceil(seconds) / 60) + ':' + String(Math.ceil(seconds) % 60).padStart(2, '0')
export class Attempt {
  readonly pressure?: Pressure
  remaining = Infinity
  get gate() {
    if (this.run.phase === 1 && !this.run.recovered && this.pressure && !this.pressure.done)
      return this.pressure
  }
  get timedOut() {
    return this.remaining <= 0
  }
  tick(seconds: number) {
    if (!this.run.recovered && seconds > 0) this.remaining = Math.max(0, this.remaining - seconds)
  }
  readonly index: number
  readonly baseline: number
  readonly limit: number
  constructor(
    readonly key: Campaign,
    readonly run: Run,
    readonly level: Difficulty = 'medium',
  ) {
    this.index = run.index
    this.baseline = run.misses
    this.limit = allowance(key, this.index, level)
    if (level === 'hard') {
      this.remaining = deadline(key, this.index)
      this.pressure = new Pressure(key, this.index, run instanceof Recovery ? run.seed : this.index + 1)
    }
  }
  get left() {
    return this.limit - (this.run.misses - this.baseline)
  }
  get failed() {
    return this.timedOut || (this.limit > 0 && this.left <= 0)
  }
  get guided() {
    return this.limit === 0
  }
  get label() {
    if (this.guided) return this.level === 'easy' ? 'Easy · Unlimited tries' : 'Guided · Free retries'
    return this.left === 1 ? 'Last chance' : this.left + ' chances left'
  }
  // Previewing evidence never increments misses. A relay covers one rejection.
  protect(before: number, relay: boolean) {
    if (this.run.misses <= before || (!this.guided && !relay)) return false
    this.run.misses = before
    return !this.guided
  }
  retry(): Run {
    const old = this.run
    const next =
      old instanceof Recovery
        ? new Recovery(this.index, old.seed, old.rush, old.pg19, old.single)
        : new Shift(this.index, old.single)
    next.seconds = old.seconds
    next.misses = this.baseline
    if (old instanceof Shift && next instanceof Shift) next.restored = old.restored.slice(0, this.index)
    if (old instanceof Recovery && next instanceof Recovery)
      next.discarded = old.discarded + Number(old.spoiled)
    return next
  }
}

// The player can ask for a clue without spending a chance or leaving the terminal.
const notes: Record<Campaign, readonly (readonly [string, string])[]> = {
  pg19: [
    [
      'A physical standby already has the rows. Match the source version and system ID before changing anything. DDL means schema changes, such as adding a column.',
      'Apply capacity must beat incoming writes. For a safe handoff, budget for arrivals during the pause, then verify both the rows and the next ID.',
    ],
    [
      'Look for three wait names that describe ways to lock buffer contents. Cleanup waits for other pins to go away.',
      'Find the most waits, then benchmark alternatives. A fast result still has to fit the write-ahead log budget.',
    ],
    [
      'NOT IN must rule out every value. Comparing with NULL gives unknown. WHERE only keeps true.',
      'A clean sample says nothing about the next insert. Give the planner a guarantee on each side of the comparison.',
    ],
    [
      'First exclude rows where both work flags are false. Among eligible entries, the largest score wins this snapshot.',
      'Only the index phases can share work here. Add the serial heap scan to each measured index time.',
    ],
    [
      'The replacement heap and indexes need 480 GiB before the change log. Estimate updates over 1,200 seconds and check the tracking limit too.',
      'A short timeout bounds waiting for each lock. It cannot limit time holding it. A report that took an old snapshot without touching the table may see no rows after the rewrite.',
    ],
  ],
  rush: [
    [
      'Follow who waits on whom. An earlier incompatible waiter can block a later reader. An idle holder has no running statement to cancel.',
      'Use the wait event and its workload trace together. Think about locks per query, writers per page and nested transactions.',
    ],
    [
      'Divide the first eligible dead-row count by the accumulation rate. Eligibility is only the earliest possible start.',
      'This is the pg_repack extension. Reserve room for a second copy and the log, then keep the report alive through a safe swap window.',
    ],
    [
      'Estimate copy time first. Multiply that by WAL production and check source throughput separately.',
      'Use the spare apply rate to drain the backlog. Keep one writer, prove the final change arrived and check the sequence before routing.',
    ],
  ],
  recovery: [
    [
      'A few readable rows tell you little about the rest of the backup. Compare each object to its trusted digest.',
      'Rehearse recovery to the target and validate what comes back. File checks alone cannot show that the backup starts.',
    ],
    [
      'Check normal recovery first. Preserve the original. Any last-resort reset belongs on a stopped, isolated copy with the matching major version.',
      'Count is only one check. Match each exported receipt to the signed journal by ID and amount.',
    ],
    [
      'Examine the evidence for each row version before changing the copy. Visibility and damaged payloads require different treatment.',
      'Rebuilding this index cannot restore the lost row. Compare IDs and seats with the independent manifest.',
    ],
  ],
  classic: [
    [
      'Find the direct blocker for this waiting PID. A total count of locks cannot identify it.',
      'An idle transaction has no executing statement to cancel. Work in the verified owner session.',
    ],
    [
      'Compare the two readings. Is the cleanup horizon moving while dead versions accumulate?',
      'Check who owns the old snapshot and confirm it is safe to abandon before ending a session.',
    ],
    [
      'Work areas belong to individual plan operations. The hash limit includes a multiplier.',
      'Measure the workload at several budgets. Use the smallest that eliminates spills and keep the setting transaction-local.',
    ],
    [
      'Look for statistics about completed WAL archive attempts, separate from streaming replication.',
      'Read the failing destination message. Preserve the WAL chain and confirm that retries succeed.',
    ],
    [
      'Compare flushed and replayed positions on B in two samples. A growing local gap points to replay.',
      'The measurements distinguish a pause from a slow apply path. Retest the lag after removing the confirmed constraint.',
    ],
  ],
}
export function advice(key: Campaign, index: number, phase: number) {
  return notes[key][index][phase]
}

// Mark both safe and unsafe answers in a decision, without revealing the result.
const decisions = new Set([
  'refresh',
  'route',
  'apply',
  'convert',
  'wire',
  'trace',
  'deploy',
  'release',
  'plan',
  'dispatch',
  'allocate',
  'build',
  'rehearse',
  'report',
  'respond',
  'tune',
  'run',
  'vacuum',
  'swap',
  'retry',
  'prepare',
  'upgrade',
  'copy',
  'drain',
  'fence',
  'switch',
  'sync',
  'take',
  'replay',
  'trust',
  'reset',
  'dump',
  'open',
  'patch',
  'audit',
  'kill',
  'freeze',
  'index',
  'validate',
])
export function graded(a: Attempt, op: string) {
  return !a.guided && decisions.has(op)
}
export function ticketHint(a: Attempt) {
  if (a.gate) return a.gate.current.hint
  if (a.key === 'pg19' && a.index === 0 && !a.run.phase && a.run instanceof Recovery) {
    const s = a.run.study
    if (s.step)
      return 'Green is already stopped. Check extension binaries and replication state. PG19 no longer accepts the old io_workers setting.'
    if (!s.matchedSpare)
      return 'Blue is on PG18. Look for a physical standby with the same system ID. You can inspect all three spares safely.'
    if (!(s.flags & 1))
      return 'Freeze schema changes on Blue. Ticket purchases can continue while you hold changes to table definitions.'
    return 'Preview the conversion on Green. Both servers are still on PG18, so match the tool to that version.'
  }
  return advice(a.key, a.index, a.run.phase)
}
export function guide(a: Attempt, relay: boolean) {
  const label = a.guided ? a.label : a.label + (relay ? ' · Relay ready' : '')
  return (
    `<details class="fieldNotes">
  <summary><span>${label}</span><b>Get a hint</b></summary>
  <p>${ticketHint(a)}</p>
  <small>${a.guided ? 'Experiment freely. Unlimited tries here. Mistakes cost no points.' : 'A rejected decision costs 25 points and one chance. At zero, retry this incident. Hints and previews are free.'}</small>
  </details>` +
    (a.guided
      ? ''
      : '<div class="stakes">◆ Decision · ' +
        (relay
          ? 'Relay covers the next error'
          : a.left === 1
            ? 'One more error ends this attempt'
            : 'Wrong choice costs 1 chance and 25 pts') +
        '</div>')
  )
}
