import { contentMask } from './scanner'
import type { Attempt } from './attempt'
import { Shift } from './shift'
import { waits } from './operations'
import { orderRate, writeRate } from './workload'
import { backendPid } from '../upstream/src/world/layout'

// One source for console instruments and the little fleet directly over each terminal.
// Drones are a schematic. The counters come from the incident, not the ambient simulator.
export type Flow = 'flow' | 'wait' | 'slow' | 'ready' | 'offline' | 'retry'
const fmt = (n: number) => n.toLocaleString('en-US')
function line(source: string, destination: string, value: string, detail: string, state: Flow = 'flow') {
  return { source, destination, value, detail, state }
}
export type Circuit = ReturnType<typeof line>
export function circuit(attempt: Attempt): Circuit {
  const r = attempt.run,
    i = r.index,
    b = !!r.phase
  if (r.recovered) {
    if (r instanceof Shift) return line(r.target.area, 'Verified', r.restored[i], r.outcome, 'ready')
    const values = r.pg19
      ? ['Green is writing', 'Replay within budget', 'Gate reopened', 'Cleanup on time', 'Rows verified']
      : r.rush
        ? ['Queues cleared', 'Space reclaimed', 'New writer live']
        : ['WAL replay verified', 'Receipts reconciled', 'Bookings reconciled']
    return line(r.target.area, 'Verified', values[i], r.current.name + ' · Both stops complete.', 'ready')
  }
  if (r instanceof Shift) {
    const sim = r.sim.state
    if (i === 0) {
      const edge = sim.locks[0]
      return line(
        'PID ' + backendPid(edge.waiter),
        b ? 'PID ' + backendPid(edge.holder) : 'Lock owner',
        r.alarm,
        b
          ? 'Requests wait for the owning transaction to end.'
          : 'A checkout is waiting. Trace its blocker.',
        'wait',
      )
    }
    if (i === 1)
      return line(
        'Dead tuples',
        'Vacuum',
        r.alarm,
        'Old snapshots can hold the cleanup horizon back.',
        'wait',
      )
    if (i === 2)
      return line(
        'Sort',
        'Temp files',
        r.lab ? fmt(r.lab.files) + ' new files' : r.alarm,
        r.lab ? r.trialReport : 'Watch the spill count as you change the sort budget.',
        r.lab?.files === 0 ? 'ready' : 'slow',
      )
    if (i === 3)
      return line(
        'pg_wal',
        'Archive',
        r.alarm,
        'An unsuccessful archive command leaves segments waiting for retry.',
        'wait',
      )
    return line(
      'Flushed WAL',
      'Replay',
      r.alarm,
      'Flushing WAL to disk and replaying it are separate stages.',
      'slow',
    )
  }
  const { study: s, ops: o } = r
  if (r.pg19) {
    if (i === 0) {
      if (!b && !s.step && s.choice >= 0 && !s.dryRun) {
        const match = s.matchedSpare
        return line(
          'Blue · 18',
          'Spare ' + (s.choice + 1),
          match ? 'Standby matched' : 'Spare rejected',
          match
            ? 'The source and version match. No data moved. Blue still takes every order.'
            : `Inspection only. Blue still takes ${orderRate}. Check another spare.`,
          match ? 'ready' : 'flow',
        )
      }
      if (!b)
        return s.step
          ? line(
              'Blue · 18',
              'Green · 18',
              'Subscriber stopped',
              'The physical standby is now a logical subscriber. Changes accumulate on Blue during the upgrade.',
              'wait',
            )
          : line(
              'Blue · 18',
              'Standby',
              orderRate,
              s.dryRun
                ? 'Dry run only. The spare is still physical.'
                : 'Physical replication carries WAL to the spare. Orders still go to Blue.',
            )
      if (s.step === 2)
        return line(
          'Orders',
          'Gateway',
          fmt(s.queued) + ' queued',
          s.sync
            ? 'Sequence aligned. Writes are still fenced.'
            : 'Apply stopped at the marker. Check the next order ID before releasing traffic.',
          'wait',
        )
      if (s.step === 1)
        return line(
          'Blue · 18',
          'Green · 19',
          s.tail + ' MiB tail',
          s.buffer
            ? fmt(s.buffer) + ' gateway slots reserved.'
            : 'The tail must drain during the write pause.',
          'slow',
        )
      if (s.surge.state === 'won')
        return line(
          'Blue · 18',
          'Green · 19',
          s.surge.lagLabel + ' tail',
          'All three surges cleared. The reserve is off.',
          'ready',
        )
      const u = s.surge,
        active = u.state === 'running'
      const incoming = active ? u.incoming : 180,
        apply = active ? u.apply : s.rate
      return line(
        'Blue · 18',
        'Green · 19',
        (active ? u.lagLabel : s.lag + ' GiB') + ' backlog',
        apply
          ? incoming +
              ' MiB/s in · ' +
              apply +
              ' MiB/s apply. ' +
              Math.abs(incoming - apply) +
              ' MiB/s ' +
              (apply > incoming ? 'draining.' : 'building up.')
          : 'All tables together add 180 MiB/s in the console rehearsal.',
        !apply ? 'slow' : apply > incoming ? 'flow' : 'wait',
      )
    }
    if (i === 1)
      return b
        ? line(
            'Backend',
            'Buffer pool',
            s.scanner.state === 'running' ? s.scanner.name : s.scanner.tags + ' of 3 tagged',
            'Requests for the same hot page compete for its content lock.',
            s.scanner.state === 'won'
              ? 'ready'
              : s.scanner.state === 'running' && s.scanner.marked
                ? 'flow'
                : 'slow',
          )
        : line(
            'Wait events',
            'Pager',
            s.coverage + ' samples',
            s.flags === contentMask
              ? 'Content waits isolated. Connect the repaired pager.'
              : s.unrelated + ' outside the content lock group.',
            s.flags === contentMask ? 'ready' : 'slow',
          )
    if (i === 2)
      return b
        ? line(
            'Planner',
            'Query Lab',
            'NOT IN',
            'Check both sides of the comparison for possible NULLs.',
            'slow',
          )
        : line(
            'Tickets',
            'Gate',
            s.choice === 2 ? '9,999 eligible' : '0 admitted',
            s.choice === 2
              ? 'Preview only. One known ban remains. Release the gate when ready.'
              : 'Trace the exclusion list through SQL three-valued logic.',
            s.choice === 2 ? 'ready' : 'wait',
          )
    if (i === 3)
      return b
        ? line(
            'Leader',
            'Indexes',
            s.choice >= 0 && s.probes & (1 << s.choice) ? s.duration + ' s replay' : '3 eligible indexes',
            'The serial heap scan takes 40 s. Only eligible index phases can use helpers.',
            s.choice >= 0 && s.probes & (1 << s.choice) && s.duration <= 90 ? 'ready' : 'slow',
          )
        : line(
            'Scheduler',
            'Worker',
            s.step ? '1 dispatched' : '1 worker free',
            s.choice < 0
              ? 'Check eligibility before comparing scores.'
              : s.priority[s.choice].name +
                  ' · score ' +
                  s.priority[s.choice].score.toFixed(2) +
                  ' · ' +
                  s.priority[s.choice].detail,
            s.step ? 'flow' : 'slow',
          )
    if (!b)
      return line(
        'sales_dec',
        'New heap',
        s.choice < 0 ? '480 GiB base' : (s.changes / 1e6).toFixed(1) + 'M updates',
        'REPACK (CONCURRENTLY) decodes changes while it copies the leaf.',
        s.changes > 104e6 ? 'wait' : 'flow',
      )
    const gate = attempt.gate,
      p = gate?.swapPreview
    if (p)
      return line(
        'ACCESS SHARE',
        'Swap',
        fmt(p.delayed) + ' delayed',
        fmt(p.peak) +
          ' ms peak · ' +
          p.attempts +
          ' request' +
          (p.attempts === 1 ? '' : 's') +
          '. ' +
          (!p.swapped
            ? 'Timeout discards the copy.'
            : p.policy === 'retry'
              ? 'pg_repack keeps the copy across lock retries.'
              : 'Later queries queue behind ACCESS EXCLUSIVE.'),
        p.policy === 'retry' ? 'retry' : p.swapped ? 'wait' : 'offline',
      )
    if (gate?.stage)
      return line(
        'pg_repack',
        'Swap',
        'Retry window',
        'Short lock requests can still hold up new arrivals.',
        'retry',
      )
    if (s.step === 2)
      return line('New heap', 'Report', 'Swap complete', 'A snapshot can outlive a table rewrite.', 'ready')
    if (!gate && s.choice >= 0 && s.step)
      return line(
        'Rewrite',
        'Lock',
        fmt(s.queueDelay) + ' ms delay',
        'The limit applies to each acquisition. It does not limit the time spent holding the lock.',
        s.queueDelay > 250 ? 'wait' : 'slow',
      )
    return line(
      'Rewrite',
      'Swap',
      gate ? '60 s reader' : 'Final lock',
      'REPACK (CONCURRENTLY) needs ACCESS EXCLUSIVE. New arrivals can queue before it gets the lock.',
      'wait',
    )
  }
  if (r.rush) {
    if (i === 0)
      return line(
        b ? 'Backend' : 'Session',
        b ? 'LWLock' : 'Lock queue',
        waits[o.round].event,
        b
          ? 'Read the wait sample before changing the workload.'
          : 'A queued request can block a later arrival.',
        'wait',
      )
    if (i === 1)
      return b
        ? line(
            'Changes',
            'pg_repack',
            'Trigger log',
            'Writes add changes during the copy. The log must drain before the swap.',
            o.repack ? 'retry' : 'flow',
          )
        : line(
            'Dead tuples',
            'Worker',
            'Vacuum threshold',
            'Tune the trigger against the actual worker budget.',
            'slow',
          )
    return line(
      'Blue · 17',
      'Green · 18',
      o.migration >= 4 ? fmt(o.pending) + ' waiting' : writeRate,
      o.migration >= 4
        ? 'The application holds arrivals during the fence.'
        : 'The physical size sets the copy time. Watch the backlog.',
      o.migration >= 4 ? 'wait' : 'flow',
    )
  }
  if (i === 0)
    return line(
      'Backup',
      'WAL replay',
      b ? 'Recovery target' : 'Two copies',
      'The target can require WAL beyond the end of the backup.',
      b ? 'flow' : 'slow',
    )
  if (i === 1)
    return line(
      'Isolated copy',
      'Export',
      r.imported ? 'Imported' : r.exported ? 'Exported' : r.reset ? 'Reset copy' : 'WAL damaged',
      'Check the recovered rows against the external ledger.',
      r.exported ? 'flow' : 'offline',
    )
  return line(
    'Block ' + r.block,
    'Manifest',
    b ? r.extracted.length + ' extracted' : 'Damaged heap',
    'Discarding a tuple cannot restore its payload. Reconcile against the manifest.',
    b ? 'slow' : 'offline',
  )
}
