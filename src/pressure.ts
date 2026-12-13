import type { Campaign } from './dialogue'
import { arrivalsDuringMs, leafQueriesPerSecond, leafRate } from './workload'

// Extra decisions at the second console. Timings and workloads are simulated.
// Each option carries the outcome of actually committing to that plan.
type Option = [label: string, error?: string]
type Stage = {
  title: string
  trace: string
  prompt: string
  options: Option[]
  hint: string
  result: string
}
const incident = (
  title: string,
  trace: string,
  prompt: string,
  hint: string,
  result: string,
  ...options: Option[]
): Stage => ({ title, trace, prompt, hint, result, options })

// Mirrors lock_exclusive in pg_repack at bdf2ce2. The request is released
// between attempts. The modeled admission delay includes the final lock hold.
// Model continuous arrivals to the same leaf and immediate queue drain on timeout.
// Ignore scheduler and retry overhead. The 90 ms includes final catch-up and swap.
export function swapTrace(readerMs: number, policy: 'short' | 'long' | 'retry') {
  if (!Number.isFinite(readerMs) || readerMs < 0 || readerMs > 60000)
    throw new RangeError('Reader outside the replay window')
  let remaining = readerMs,
    attempts = 0,
    peak = 0
  const hold = 90
  for (;;) {
    const cap = policy === 'retry' ? Math.min((attempts + 1) * 100, 1000) : policy === 'short' ? 200 : 90000
    attempts++
    const wait = Math.min(cap, remaining)
    const swapped = remaining < cap
    peak = Math.max(peak, wait + (swapped ? hold : 0))
    remaining -= wait
    if (swapped || policy !== 'retry')
      return { attempts, peak, swapped, delayed: arrivalsDuringMs(leafQueriesPerSecond, peak) }
  }
}
const policies = ['short', 'long', 'retry'] as const
const longReader = 60000
const swap = incident(
  'The 60-second reader',
  `sales_dec · 480 GiB with indexes · 20 min copy\n${leafRate} on this leaf · max stall 1.2 s\nACCESS SHARE · 60 s left at swap`,
  'Every native REPACK (CONCURRENTLY) meets a reader at swap. No cancellations. All other locks are free. Preview both lock_timeout settings, then choose.',
  'An ACCESS EXCLUSIVE request can stall later readers before it even gets the lock. Look for a tool that can retry just the lock.',
  'Skipped the single native swap attempt.',
  [
    'Native · lock_timeout = 200 ms',
    'The lock request times out after 200 ms. The entire 20-minute native rewrite rolls back. Repeating it in the same workload wastes another copy.',
  ],
  [
    'Native · lock_timeout = 90 s',
    `The ACCESS EXCLUSIVE request stalls later traffic for a minute. With 90 ms for final catch-up and swap, ${swapTrace(longReader, 'long').delayed.toLocaleString('en-US')} queries wait in this model.`,
  ],
  ['Switch to pg_repack · retry the swap lock'],
)
const extension = incident(
  'Keep every report alive',
  'PG19 · pg_repack available for this leaf\nNondeferrable PK · DDL frozen · triggers allowed\nExtra volume attached · 1.2 TiB free · log drains',
  'Setup and swap require ACCESS EXCLUSIVE. Setup is clear. The report starts just before swap and holds ACCESS SHARE for 60 s. Pick a retry policy.',
  'The wait budget controls when the tool gives up or interferes with other sessions. It is separate from each short lock attempt.',
  'pg_repack kept its copy across lock retries. The simulated swap fit the 1.2 s stall budget. Both ACCESS EXCLUSIVE lock windows still need monitoring.',
  [
    '--wait-timeout=5',
    'After the wait budget expires the default policy can cancel conflicting queries and eventually terminate sessions. The report must finish.',
  ],
  [
    '--no-kill-backend --wait-timeout=5',
    'This abandons the job before the minute-long reader releases its lock. The no-kill policy protects readers but cannot create a clear window.',
  ],
  ['--no-kill-backend --wait-timeout=90'],
)
const notNull = incident(
  'Close the hole',
  'Production · blocked.id · 2.4 TiB · PG19\nNo validated proof · estimated scan 38 min\nNew writes contain IDs · 17 legacy NULLs',
  'A bad import just surfaced on the live table. Keep sales running. A brief DDL window is open. Which first transaction stops new violations without scanning the heap?',
  'PG18 added named NOT NULL constraints with deferred validation. An unvalidated constraint still checks new row versions.',
  'Released ACCESS EXCLUSIVE at commit. New and updated rows must now have a non-null id.',
  [
    'ALTER COLUMN id SET NOT NULL',
    'With no proof the scan holds ACCESS EXCLUSIVE, blocking reads and writes until it fails on a NULL. A short lock_timeout only limits acquisition.',
  ],
  ['ADD CONSTRAINT gate_nn NOT NULL id NOT VALID · COMMIT'],
  [
    'ADD CONSTRAINT gate_nn NOT NULL id NOT VALID · VALIDATE before COMMIT',
    'Locks last through commit. Scanning in that same transaction keeps ACCESS EXCLUSIVE. The old NULLs also fail validation.',
  ],
)
const validate = incident(
  'Finish the rollout',
  'gate_nn · convalidated = false\n17 old violations · verified IDs available\nBrief ACCESS EXCLUSIVE window closed · sales resumed',
  'The new guard is committed. Correct the historic records and prove every row satisfies the constraint.',
  'Validation can coexist with ordinary reads and writes. Do the repair first, then use a separate transaction.',
  'Repaired 17 rows. VALIDATE CONSTRAINT scanned under SHARE UPDATE EXCLUSIVE. PG18 and PG19 both support this two-phase DDL.',
  [
    'VALIDATE CONSTRAINT gate_nn immediately',
    'Validation finds one of the 17 old NULLs. NOT VALID skipped the historical check. It did not repair anything.',
  ],
  [
    'Backfill in batches · ALTER COLUMN id SET NOT NULL',
    'SET NOT NULL validates an existing unvalidated constraint under the stronger lock. That blocks traffic during the scan.',
  ],
  ['Backfill from verified IDs · commit · VALIDATE CONSTRAINT gate_nn'],
)
const cases: Record<Campaign, Stage[][]> = {
  pg19: [
    [
      incident(
        'The missing platform',
        'Green · subscriber upgraded to 19\nBlue · publisher on 18 · 50 TiB\nOrders catching up · unlogged seat cache empty',
        'The seat cache is rebuildable. A release also wants to rename a published column on Blue. What must happen before handoff?',
        'Logical replication does not transfer unlogged tables or DDL.',
        'Deferred the rename and scheduled a cache rebuild from verified orders after the final marker, before reopening.',
        [
          'Refresh the publication to copy the cache',
          'An unlogged table is outside the publication. Refreshing cannot make it durable or copy it.',
        ],
        ['Hold the rename · rebuild from verified orders after the final marker'],
        [
          'Run the rename on Blue alone',
          'Logical replication does not send DDL. Different column names can break apply.',
        ],
      ),
    ],
    [
      incident(
        'The misleading total',
        'Backend sample counts · 100 ms interval\nBufferExclusive 410 · BufferCleanup 980\nBufferMapping 94 · trace pins one page',
        'Which follow-up investigates the most frequent sample without mixing it into the content-lock alert?',
        'A cleanup lock needs the other pins to disappear.',
        'Kept cleanup separate and investigated long-held pins.',
        [
          'Merge all three into one content alert',
          'That mixes cleanup, buffer mapping and content locks. The pager would report unrelated causes.',
        ],
        ['Trace holders of long-lived pins separately'],
        [
          'Increase work_mem for every backend',
          'The trace shows a page waiting for pins. There is no spill evidence.',
        ],
      ),
    ],
    [notNull, validate],
    [
      incident(
        'No workers at the depot',
        'PG19 · autovacuum_max_parallel_workers = 2\nmax_parallel_workers = 8 · all 8 in use\nThree eligible indexes · no free parallel workers',
        'Sales cannot lose cleanup time to an untested setting. What capacity can the next autovacuum count on right now?',
        'A per-vacuum limit does not reserve any workers from the global pool.',
        'Reserved a new benchmark window after parallel capacity returned.',
        [
          'Two workers are guaranteed',
          'That cap is not a reservation. Other parallel work has already claimed the pool.',
        ],
        ['Leader alone · retest when capacity returns'],
        [
          'Split the heap scan across three workers',
          'Parallel vacuum shares eligible index work. The heap scan stays with the leader.',
        ],
      ),
    ],
    [swap, extension],
  ],
  rush: [
    [
      incident(
        'The phantom blocker',
        'pid 71 · idle in transaction · ACCESS SHARE\npid 84 · queued ACCESS EXCLUSIVE\npid 92 · later reader · ACCESS SHARE',
        'The migration can be retried. The report must stay connected. How do you release reader 92 first?',
        'Two ACCESS SHARE requests are compatible. Look at the request between them.',
        'Removed the queued migration before coordinating cleanup of the idle session.',
        ['Cancel the waiting migration in 84'],
        [
          'Cancel the statement in 71',
          'An idle transaction has no executing statement to cancel. Its lock remains.',
        ],
        [
          'Terminate 71',
          'Disconnecting the report violates the incident constraint. Remove the waiting DDL first.',
        ],
      ),
    ],
    [
      incident(
        'The growing trigger log',
        'Log backlog 10 GiB · import adds 32 MiB/s\nReplay 28 MiB/s · no other changes',
        'A separate stress test shows the swap budget cannot absorb this tail. Which change lets replay catch up before the final lock?',
        'The net drain rate is replay minus incoming writes.',
        'Throttled bulk imports to let apply overtake incoming changes.',
        ['Wait 40 minutes', 'The log grows by 4 MiB every second. Waiting makes the final lock worse.'],
        ['Throttle the import to 16 MiB/s'],
        [
          'Take ACCESS EXCLUSIVE now',
          'Draining 10 GiB under ACCESS EXCLUSIVE would stop traffic for minutes.',
        ],
      ),
    ],
    [
      incident(
        'A broken return path',
        'Blue 17 · writes fenced\nGreen 18 · 42 committed sales since switch\nReverse replication absent',
        'A dashboard turns red. Which response protects every committed sale?',
        'Once Green accepts writes, Blue can no longer be assumed current.',
        'Preserved the new writes and verified a reconciliation path before changing writers.',
        ['Point all writes back to Blue', 'Those 42 committed transactions are missing on Blue.'],
        ['Fence Green · reconcile the delta before any reversal'],
        [
          'Enable writes on both',
          'Two independent writers can conflict. Keep the fence until one authoritative copy is confirmed.',
        ],
      ),
    ],
  ],
  recovery: [
    [
      incident(
        'The missing minute',
        'Verified base backup · timeline 7\nTarget follows a promotion to timeline 8\nTimeline 8 history missing locally',
        'Which evidence do you need before accepting the restore?',
        'A timeline fork changes which WAL belongs to the target branch.',
        'Verified timeline ancestry and replay to the requested point.',
        ['Recover through the nearest point on 7', 'That is the wrong branch after promotion.'],
        ['Fetch history · verify ancestry and WAL through timeline 8 · test replay to target'],
        ['Accept a clean manifest', 'File checks do not prove the required recovery chain exists.'],
      ),
    ],
    [
      incident(
        'One surviving copy',
        'Primary sealed · isolated copy stopped\nArchive now supplies the missing WAL segment',
        'The reset was authorized only as a last resort. What comes first?',
        'Prefer normal recovery on a fresh verified copy.',
        'Tried normal replay before allowing the separate last-resort drill.',
        ['Try normal recovery on a new copy'],
        [
          'Reset the sealed original',
          'This loses the preserved evidence and bypasses a newly available recovery path.',
        ],
        [
          'Treat startup as proof of consistency',
          'A bootable database does not prove committed rows or indexes are consistent.',
        ],
      ),
    ],
    [
      incident(
        'A stale tuple address',
        'Evidence · ctid (4,7) before table rewrite\nLab copy · rewritten after the ticket was filed',
        'The old address now holds a different receipt. What must you do?',
        'A ctid is a physical address of one row version.',
        'Re-identified the row version on the exact isolated copy before surgery.',
        ['Reuse the original ctid', 'A rewrite can move tuples. You would change the wrong passenger.'],
        ['Rebuild the index to recover the payload', 'An index is not a backup of the missing payload.'],
        ['Re-identify the tuple on the exact isolated copy'],
      ),
    ],
  ],
  classic: [
    [
      incident(
        'A blocker with no PID',
        'pg_blocking_pids returned {0}\nAn unresolved prepared transaction owns the lock',
        'How do you establish the outcome before touching this transaction?',
        'Check prepared transactions and the external transaction coordinator.',
        'Checked the prepared transaction with its coordinator.',
        ['Terminate backend 0', 'A prepared transaction has no ordinary backend to terminate.'],
        ['Match pg_prepared_xacts to the coordinator decision'],
        ['Assume rollback is safe', 'The global transaction may already be committed elsewhere.'],
      ),
    ],
    [
      incident(
        'The second horizon',
        'Old report closed · cleanup still pinned\nInactive physical slot · xmin 840\nStandby feedback on · oldest local XID 940',
        'A disconnected standby still needs this slot. What should you investigate?',
        'A physical slot can retain the last hot_standby_feedback xmin across a disconnect.',
        'Checked the standby connection, its old snapshots and the slot’s xmin after feedback resumed.',
        [
          'Restart vacuum repeatedly',
          'Vacuum cannot remove tuples still required by the protected horizon.',
        ],
        ['Drop the slot immediately', 'Dropping it can break the consumer and force resynchronization.'],
        ['Identify the consumer · restore feedback and check its snapshots'],
      ),
    ],
    [
      incident(
        'The hash multiplier',
        '8 simultaneous serial sessions · two live hash nodes each\nwork_mem 32 MiB · hash_mem_multiplier 2',
        'Estimate the combined hash budgets alone. Ignore executor overhead.',
        'Count nodes, multiply by sessions and apply the hash multiplier.',
        'Computed a nominal 1 GiB across live hash nodes. Actual memory depends on execution.',
        ['256 MiB', 'That counts only one base budget per session.'],
        ['512 MiB', 'Two nodes per session and the multiplier both matter.'],
        ['1 GiB'],
      ),
    ],
    [
      incident(
        'A filename collision',
        'Archive target exists · same WAL name\nDifferent digest · source retained',
        'How should the archive command respond?',
        'Only identical, safely persisted content can be treated as a successful repeat.',
        'Failed closed on a mismatched archived segment and investigated the destination.',
        ['Overwrite the archived file', 'That can destroy another recovery chain.'],
        [
          'Return success and skip',
          'A false success allows PostgreSQL to recycle the only correct segment.',
        ],
        ['Return failure · preserve both and investigate'],
      ),
    ],
    [
      incident(
        'The lag illusion',
        'Same timeline · replay LSN = primary flush LSN\nLast transaction replayed 40 min ago\nPrimary idle since then',
        'What do these readings prove?',
        'Time since the last replayed commit or abort keeps rising even if the primary is idle.',
        'Separated an idle primary from a real replay backlog.',
        ['Forty minutes of pending writes', 'There is no measured byte gap in this snapshot.'],
        ['No byte gap now · check again under writes'],
        [
          'A receiver restart is required',
          'The timestamp alone provides no evidence of a transport failure.',
        ],
      ),
    ],
  ],
}

export class Pressure {
  stage = 0
  selected = -1
  previews = new Set<number>()
  error = ''
  readonly steps: Stage[]
  constructor(
    key: Campaign,
    index: number,
    private seed: number,
  ) {
    this.steps = cases[key][index]
  }
  get current() {
    return this.steps[this.stage]
  }
  get done() {
    return this.stage >= this.steps.length
  }
  get result() {
    return this.steps
      .slice(0, this.stage)
      .map((s) => s.result)
      .join(' ')
  }
  get options() {
    const opts = this.current.options
    return opts.map((_, i) => opts[(i + this.seed + this.stage) % opts.length])
  }
  get swapPreview() {
    if (this.current !== swap || this.selected < 0) return
    const policy = policies[swap.options.indexOf(this.options[this.selected])]
    return { policy, ...swapTrace(longReader, policy) }
  }
  get ready() {
    return this.current !== swap || (this.previews.has(0) && this.previews.has(1))
  }
  select(i: number) {
    if (this.done || !Number.isInteger(i) || !this.options[i]) return
    this.selected = i
    this.error = ''
    this.previews.add(this.current.options.indexOf(this.options[i]))
  }
  commit() {
    if (this.done || !this.ready || this.selected < 0) return 'skip'
    this.error = this.options[this.selected][1] ?? ''
    if (this.error) return 'fail'
    this.stage++
    this.selected = -1
    this.previews.clear()
    return 'ok'
  }
  view() {
    const s = this.current
    const replay = s === swap
    let trace = ''
    if (replay && this.selected !== -1) {
      const t = this.swapPreview!
      trace = `<div class="swapTrace"><b>${t.attempts} lock request${t.attempts === 1 ? '' : 's'} · ${t.peak.toLocaleString('en-US')} ms peak</b>
        <div class="lockstrip" aria-hidden="true">${Array.from({ length: t.attempts }, (_, i) => '<i style="flex:' + Math.min(i + 1, 10) + '"></i>').join('')}</div>
        ${t.delayed.toLocaleString('en-US')} queries in the longest stall · ${t.swapped ? '90 ms final hold included' : 'copy lost after 20 min'}
        <small>Model · 60 s reader · queues clear on timeout · 90 ms includes final replay</small></div>`
    }
    return `<div id="recovery" class="pressure">
     <div class="instrument"><small>Hard · ${this.steps.includes(swap) ? 'Swap strategy' : 'Separate drill'} / ${this.stage + 1} of ${this.steps.length} · ${s.title}</small><b>${s.trace}</b></div>
     <p>${s.prompt}</p>
     ${this.options.map(([name], i) => `<button data-preview="${i}" aria-pressed="${this.selected === i}">${replay ? '▷ ' : ''}${name}</button>`).join('')}
     ${trace}
     <button class="decision" id="commitPlan" ${this.selected < 0 || !this.ready ? 'disabled' : ''}>${!this.ready ? 'Replay both native timeouts' : replay ? 'Commit strategy' : 'Commit decision'} →</button></div>`
  }
}
