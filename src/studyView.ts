import { filters } from './scanner'
import { windows, Study } from './study'
const fmt = (n: number) => n.toLocaleString('en-US')
function handoff(step: number) {
  return (
    '<div class="handoff" aria-label="Upgrade progress">' +
    ['Convert spare', 'Upgrade', 'Catch up', 'Switch']
      .map(
        (name, i) =>
          '<span class="' +
          (i === step ? 'now' : i < step ? 'past' : '') +
          '">' +
          (i < step ? '✓ ' : String(i + 1) + ' · ') +
          name +
          '</span>',
      )
      .join('') +
    '</div>'
  )
}
function timeline(s: Study) {
  if (s.choice < 0 || !s.step || s.conflict === 0) return ''
  const wait = Math.min(s.lockWait, s.rate || Infinity),
    hold = s.queueDelay - wait
  const percent = (ms: number) => (ms / Math.max(s.queueDelay, 250)) * 100
  return `<div class="timeline"><div><i style="width:${percent(wait)}%"></i><i style="width:${percent(hold)}%"></i></div>
 ${wait} ms waiting · ${hold ? hold + ' ms exclusive' : 'rewrite aborted'} · ${Math.ceil(s.queueDelay * 45).toLocaleString('en-US')} delayed</div>`
}
export function studyView(s: Study, job: number, phase: number) {
  const key = (op: string, label: string, n = -1, enabled = true, active = false) =>
    `<button data-op="${op}" data-n="${n}" ${enabled ? '' : 'disabled'} ${active ? 'aria-pressed="true"' : ''}>${label}</button>`
  const panel = (label: string, value: string, detail: string) =>
    `<div class="instrument"><small>${label}</small><b>${value}</b>${detail}</div>`
  const prompt = (line: string) => '<p>' + line + '</p>'
  const row = (bits: string[], three = false) =>
    '<div class="labGrid ' + (three ? 'three' : '') + '">' + bits.join('') + '</div>'
  const pick = (names: string[], three = false) =>
    row(
      names.map((v, i) => key('select', v, i, true, i === s.choice)),
      three,
    )
  const toggles = (names: string[]) =>
    names.map((v, i) =>
      key('toggle', ((s.flags >> i) & 1 ? '✓ ' : '+ ') + v, i, true, !!((s.flags >> i) & 1)),
    )
  const rates = (op: string, values: number[], unit: string, selected: number) =>
    row(
      values.map((v) => key(op, v + ' ' + unit, v, true, v === selected)),
      true,
    )
  const scope = (max: number, amount: number) =>
    '<div class="gauge"><i style="width:' + Math.min(100, (amount / max) * 100) + '%"></i></div>'
  const cache = s.cache ? '<p class="reading">' + s.cache + '</p>' : ''
  const selected = s.choice >= 0
  switch (job * 2 + phase) {
    case 0:
      if (!s.step) {
        const spare = selected ? s.targets[s.choice] : ''
        return (
          handoff(0) +
          panel(
            'pg_createsubscriber · 45,000 orders/s',
            'PG18 · physical source · ID 7D2',
            'Blue stays online. Find a stopped PG18 standby of Blue to convert to logical replication. Its 50 TiB are already there. IDs are abbreviated.',
          ) +
          prompt('Match the major version and system ID. Pick a spare to inspect it for free.') +
          pick(
            s.targets.map((x, i) => 'Spare ' + (i + 1) + '<span>' + x + '</span>'),
            true,
          ) +
          (!selected
            ? ''
            : !s.matchedSpare
              ? '<p class="reading mismatch">' +
                (spare.includes('empty')
                  ? 'Empty cluster. A newer version cannot supply Blue’s missing rows.'
                  : 'Different system ID. This standby belongs to another cluster.') +
                ' Try another spare.</p>'
              : '<p class="reading">Same source. Keep orders flowing but freeze schema changes. Logical replication won’t carry DDL.</p>' +
                toggles(['Freeze DDL on Blue and keep Green in sync'])[0] +
                (s.flags & 1
                  ? prompt(
                      'Run on Green. Match the binary to both servers. This converts the physical spare. It will stop following Blue’s physical WAL stream.',
                    ) +
                    '<pre class="command">pg_createsubscriber -D /data/green -p 5433 -P "host=blue dbname=tickets" -d tickets</pre>' +
                    (s.dryRun
                      ? '<p class="reading" id="dryResult">Dry run ✓ · Still a physical standby. The plan uses the existing rows, creates a publication and slot on Blue, and promotes Green to set up its subscription. Keep another standby for failover.</p>'
                      : key('preflight', 'Preview pg_createsubscriber --dry-run · Free')) +
                    row([18, 19].map((v) => key('convert', 'PG' + v + ' · pg_createsubscriber', v)))
                  : ''))
        )
      }
      return (
        handoff(1) +
        panel(
          'pg_createsubscriber ✓ · Green stopped',
          'PG18 physical standby → PG18 logical subscriber',
          'No initial table copy. One publication on Blue, one subscription on Green. All required tables logged, keyed and ready. No large objects. WAL and worker capacity checked.',
        ) +
        prompt(
          'Prepare Green for pg_upgrade. Choose both checks. PG19 replaces io_workers with a dynamic worker pool.',
        ) +
        toggles([
          'Carry over the old io_workers setting',
          'Stage matching PG19 extension binaries',
          'Verify table states and replication origin capacity',
        ]).join('') +
        key('upgrade', 'Run pg_upgrade --check, upgrade and start Green →', -1, !!s.flags)
      )
    case 1:
      if (!s.step && s.surge.state === 'won')
        return (
          panel(
            'Standby B • Field rehearsal passed',
            'Three surges · 600 simulated seconds',
            s.surge.summary + ' Normal apply capacity is back at 360 MiB/s.',
          ) + key('acceptRun', 'Use measured tail · size the gateway queue →')
        )
      if (!s.step)
        return (
          handoff(2) +
          panel(
            'Green • PostgreSQL 19',
            'Lag ' + s.lag + ' GiB · +180 MiB/s',
            'Apply to a ' + s.tail + ' MiB tail within 600 s. Slot retention checked.' + scope(96, s.lag),
          ) +
          (s.surge.state === 'lost'
            ? prompt(s.surge.summary + ' Retry outside or run the steady workload here.')
            : s.surge.state === 'running'
              ? prompt(
                  'Field rehearsal paused. Return to the street to finish or use the steady workload below.',
                )
              : '') +
          prompt(
            'New writes add 180 MiB every second. Pick a replay speed and watch the estimate. Your target is ten minutes.',
          ) +
          rates('rate', [160, 240, 360], 'MiB/s', s.rate) +
          (s.rate
            ? '<p class="reading">' +
              (isFinite(s.seconds)
                ? s.rate -
                  180 +
                  ' MiB/s net · ' +
                  s.seconds +
                  ' s to target · ' +
                  (s.seconds <= 600 ? 'Inside window' : 'Too slow')
                : 'Backlog grows by 20 MiB/s') +
              '</p>'
            : '') +
          key('apply', 'Run catch-up', -1, !!s.rate)
        )
      if (s.step === 1)
        return (
          handoff(3) +
          panel(
            'Gateway • 45 orders/ms',
            'Fence estimate ' + s.fence + ' ms',
            '150 ms for drain, marker, ID handoff and routing + ' +
              s.tail +
              ' MiB at ' +
              s.rate +
              ' MiB/s. Readers stay online.',
          ) +
          prompt(
            'Sales cannot stop. Park incoming orders in a durable queue during the write pause. Requests expire in 500 ms. Green can drain the queue.',
          ) +
          rates('queue', [6000, 10000, 15000], 'slots', s.buffer) +
          (s.buffer
            ? '<div class="capacity">' +
              scope(s.buffer, s.queued) +
              fmt(s.queued) +
              ' orders · ' +
              fmt(s.buffer) +
              ' places · ' +
              (s.buffer < s.queued
                ? fmt(s.queued - s.buffer) + ' would overflow'
                : fmt(s.buffer - s.queued) + ' spare') +
              '</div>'
            : '') +
          key('fence', 'Fence writers · drain and verify last marker', -1, !!s.buffer)
        )
      return (
        handoff(3) +
        panel(
          'One writer · clock held · ' + fmt(s.queued) + ' orders waiting',
          'Next ticket on Green · ' + fmt((s.sync ? s.oldId : s.copiedId) + 1),
          'Blue fenced. Final marker and balances verified. Subscription disabled.<br>bigint · increment 1 · CACHE 1 · is_called true on both<br>last_value &nbsp; Blue ' +
            fmt(s.oldId) +
            ' / Green ' +
            fmt(s.sync ? s.oldId : s.copiedId),
        ) +
        prompt(
          s.sync
            ? 'The next ID is clear. Switch once, then release queued orders.'
            : 'Green has the new rows but its sequence is stale. Blue still runs PG18. How do you avoid a duplicate ticket?',
        ) +
        key('refresh', 'ALTER SUBSCRIPTION … REFRESH SEQUENCES', -1, !s.sync) +
        key('sync', 'Transfer source sequence state and verify on green', -1, !s.sync) +
        key('route', 'Switch traffic to green →')
      )
    case 2:
      return (
        panel(
          'pg_stat_activity • 120 s sample',
          'BufferContent · 0 hits',
          'Content matches ' +
            s.coverage +
            ' / ' +
            s.totalContent +
            ' · False positives ' +
            s.unrelated +
            scope(s.totalContent, s.coverage),
        ) +
        prompt(
          'Rebuild the PG18 alarm for PG19. Capture every content lock sample and leave unrelated waits out. Test as many combinations as you like before submitting.',
        ) +
        row(
          toggles(
            filters.map(
              (name, i) =>
                name +
                '<span>' +
                ['Buffer', 'Buffer', 'Buffer', 'Buffer', 'LWLock', 'old rule'][i] +
                ' · ' +
                s.samples[i] +
                '</span>',
            ),
          ),
        ) +
        key('wire', 'Submit alarm rule', -1, !!s.flags)
      )
    case 3:
      if (!s.step)
        return (
          panel(
            'Instrumented replay • counters',
            'p99 ' + s.layouts[0].ms + ' ms · counter writes',
            s.scanner.state === 'won'
              ? 'Radio bonus · The instrumented replay confirms repeated writes on block ' +
                  s.scanner.block +
                  '.'
              : 'A separate debug trace maps events to blocks. Each gate writes its own counter.',
          ) +
          prompt('Which page is the write hotspot? Compare reads and exclusive buffer waits.') +
          pick(
            [0, 1, 2].map(
              (i) =>
                'Block ' +
                (735 + i) +
                '<span>' +
                [600, 1400, 2100][i] +
                ' reads<br>' +
                (i === s.hot ? 58 + s.offset + ' waits' : i === (s.hot + 1) % 3 ? '2 waits' : '1 wait') +
                '</span>',
            ),
            true,
          ) +
          key('trace', 'Trace selected block', -1, selected)
        )
      return (
        panel(
          'Layout replay • synthetic',
          'p99 ≤ 25 ms · extra WAL ≤ 0.40 MiB/s',
          'Benchmark all three layouts. Choose the fewest pages to read per total that meet both budgets. Each replay measures extra WAL in MiB/s.',
        ) +
        pick(
          s.layouts.map(
            ({ pages, ms, wal }, i) =>
              pages +
              (i ? ' pages' : ' page') +
              '<span>' +
              (s.probes & (1 << i) ? ms + ' ms<br>+' + wal.toFixed(2) + ' WAL' : 'Untested') +
              '</span>',
          ),
          true,
        ) +
        cache +
        key('test', 'Benchmark layout', -1, selected) +
        key('deploy', 'Roll out tested layout', -1, selected && s.probes === 7)
      )
    case 4:
      return (
        panel(
          'Gate • passenger audit',
          'orders.id · primary key · 10 … 10009',
          'blocked.id · ' + s.gate + ', NULL &nbsp; / &nbsp; Expected 9,999 passengers',
        ) +
        prompt(
          'An unknown ID carries no ban. Try the original filter first, then find a fix that keeps the known ban.',
        ) +
        [
          'id NOT IN (SELECT id FROM blocked)',
          'id NOT IN (SELECT id FROM blocked WHERE id IS NULL)',
          'id NOT IN (SELECT id FROM blocked WHERE id IS NOT NULL)',
        ]
          .map((v, i) =>
            key(
              'query',
              v +
                '<span>' +
                (s.probes & (1 << i)
                  ? i === 2
                    ? '9,999 admitted'
                    : '0 admitted'
                  : i
                    ? 'Test filter'
                    : 'Run original') +
                '</span>',
              i,
              !i || !!(s.probes & 1),
              i === s.choice,
            ),
          )
          .join('') +
        cache +
        key('release', 'Open the gate', -1, selected && !!(s.probes & 1))
      )
    case 5:
      return (
        panel(
          'Query Lab • PostgreSQL 19',
          'orders.id NOT IN (SELECT id FROM blocked)',
          'orders.id is a primary key. The NULL row was quarantined. blocked.id still allows NULL. PG18 used a hashed subplan in both trials.',
        ) +
        prompt(
          'Run EXPLAIN with no changes first. Find the smallest schema change that gives a hash anti join on this fixture.',
        ) +
        (s.probes & 1
          ? toggles([
              'Add an ordinary btree index',
              'Test NOT NULL on blocked.id · lab copy',
              'Raise the statistics target',
            ]).join('')
          : '') +
        cache +
        row([
          key('explain', 'EXPLAIN'),
          key('plan', 'Save plan', -1, s.choice === s.flags && !!s.flags && !!(s.probes & 1)),
        ])
      )
    case 6:
      return (
        panel(
          'pg_stat_autovacuum_scores',
          'Worker 01 / ' + (s.step ? 'second' : 'first') + ' eligible table',
          'One database · frozen exercise snapshot · no wraparound. A real worker can see newer scores than this view.',
        ) +
        prompt('Select the next table. Each entry shows score, eligibility and size.') +
        row(
          s.priority.map(({ score, name, detail, index }) =>
            key(
              'select',
              name + ' · ' + score.toFixed(2) + '<span>' + detail + '</span>',
              index,
              !(s.step && index === s.visits[0]),
              s.choice === index,
            ),
          ),
        ) +
        key('dispatch', 'Predict next worker visit', -1, selected)
      )
    case 7:
      return (
        panel(
          'autovacuum_max_parallel_workers',
          'Window 90 s · cap policy ≤ 2',
          '40 s serial heap scan · 3 eligible indexes at 40 s each. Leader joins the helpers. One index per process per round. No cost delays in this replay.',
        ) +
        prompt(
          'Test a cap per autovacuum worker. Four slots free. City policy reserves two for passenger queries. A cap cannot guarantee workers.',
        ) +
        pick(['0 · default', '1 worker', '2 workers', '4 workers']) +
        cache +
        row([
          key('bench', 'Replay cleanup', -1, selected),
          key('allocate', 'Book crew', -1, selected && !!(s.probes & (1 << s.choice))),
        ])
      )
    case 8:
      return (
        panel(
          'Native REPACK (CONCURRENTLY)',
          '360 GiB heap + 120 GiB indexes',
          '510 GiB after WAL and decoding spill reserves · 512 B per update in this model. wal_level = replica. Worker and REPACK slot available.',
        ) +
        prompt(
          'sales is partitioned. Its logged heap leaf uses a nondeferrable primary key as replica identity. All indexes valid. Choose 20 minutes of updates to distinct rows.',
        ) +
        pick(['110k/s', '80k/s', '26k/s'], true) +
        (selected
          ? '<p class="reading">' +
            (s.changes / 1e6).toFixed(1) +
            'M updates · ' +
            (480 + (s.changes * 512) / 2 ** 30 + (s.flags & 4 ? 360 : 0)).toFixed(1) +
            ' GiB estimated</p>'
          : '') +
        toggles([
          'Target sales_dec instead of parent',
          'Run outside the transaction wrapper',
          'Order by index · planner chooses full sort',
        ]).join('') +
        key('build', 'Reserve a rewrite window →', -1, selected)
      )
    case 9:
      if (s.step === 2)
        return (
          panel(
            s.extensionSwap
              ? 'pg_repack done · separate native REPACK test'
              : 'Swap complete · independent incident replay',
            'Did we lose the passengers?',
            'Test leaf · 10,000 rows · no writes. A fresh check still sees 10,000. A REPEATABLE READ report took its snapshot ' +
              (s.reportBeforeSwap ? 'before the rewrite' : 'after the swap') +
              ' and first touches the leaf after the swap.',
          ) +
          prompt(
            'The report never held a lock on the old file. What did its SELECT count(*) return in this PG19 test?',
          ) +
          key('report', '10,000 · the report sees the replacement rows', 0) +
          key('report', '0 · the replacement rows are invisible to its snapshot', 1) +
          key('report', 'No count · the earlier report must block the swap', 2)
        )
      return (
        panel(
          'pg_stat_progress_repack • rehearsal',
          'Catch-up → ACCESS EXCLUSIVE',
          'Wait + hold ≤ 250 ms. Set lock_timeout per acquisition. No old XIDs delay initialization. 45 arrivals/ms. DDL scheduled.',
        ) +
        row(
          s.schedule.map((k, i) =>
            key(
              'select',
              windows[i] +
                '<span>' +
                [
                  'wraparound vacuum at start',
                  'dump holds read lock 60 s',
                  'old snapshot · wait 5 ms',
                  'fresh snapshot · wait 45 ms',
                ][k] +
                '</span>',
              i,
              true,
              s.choice === i,
            ),
          ),
        ) +
        rates('timeout', [0, 30, 150], 'ms', s.step ? s.rate : -1) +
        row(toggles(['Renew snapshot', 'Defer DDL'])) +
        timeline(s) +
        cache +
        key('rehearse', 'Rehearse rewrite and cut over', -1, selected && !!s.step)
      )
    default:
      return ''
  }
}

// Small, reproducible database results. The much larger traffic scenarios
// are intentionally separate from these observations in tools/rehearse.sh.
const evidence = [
  [
    'A duplicate even after catch-up',
    'PG18 · pg_createsubscriber --dry-run\nStandby preserved · postmaster stopped\nConvert on 18 · pg_upgrade on Green\nPG18 publisher → PG19 subscriber\n10,000 initial rows + 64 new orders\nSubscriber count      10,064\nFirst local insert    duplicate key\nAfter sequence sync   next ID 10,074',
    'The rows arrived with their IDs. The local sequence still pointed into that range.',
  ],
  [
    'Where the old alarm went',
    'PG18  LWLock  BufferContent\nPG19  Buffer  BufferShared\n      Buffer  BufferShareExclusive\n      Buffer  BufferExclusive\n\nSeparate waits\n      Buffer  BufferCleanup\n      LWLock  BufferMapping',
    'These are catalog entries. Only the instrumented replay identified a hot block.',
  ],
  [
    'Why the train was empty',
    'Blocked IDs          32, NULL\nNOT IN               0 admitted\nOnly NULL            0 admitted\nExclude NULL         9,999 admitted\n\nAfter cleanup and NOT NULL on both keys\nPG18  hashed SubPlan\nPG19  Hash Anti Join\n\nStaged NOT NULL on 18 and 19\nADD … NOT VALID    AccessExclusiveLock\nNew NULL rejected · existing row retained\nAfter cleanup and a separate commit\nVALIDATE    ShareUpdateExclusiveLock',
    'WHERE keeps true comparisons. A NULL makes the unmatched NOT IN result unknown. The execution plan can change with costs.',
  ],
  [
    'A high score with no work',
    'pg_stat_autovacuum_scores · audit\n470 inserts / analyze threshold 100\nscore            4.7\ndo_vacuum        false\ndo_analyze       false',
    'Routine autovacuum was disabled on this table. No wraparound work was due. A score alone cannot tell you if a worker will act.',
  ],
  [
    'An empty report after a successful swap',
    'REPACK (CONCURRENTLY) sales_dec\nBefore rewrite          10,000 rows\nOld snapshot, first read     0 rows\nFresh snapshot          10,000 rows\n\nNative final lock · timed out at 1.8 s\nSeparate pg_repack test · 600,000 rows\nSwap retries · 100 → 200 → 300 ms limits\nReader completed · heap replaced\nFinal count · 600,000 rows',
    'The older transaction took a snapshot without reading the leaf. Its first read happened after the rewrite. The data was still there.',
  ],
] as const
export function labResult(index: number) {
  const [title, trace, reason] = evidence[index]
  return (
    '<details class="fieldNotes labResult"><summary>PostgreSQL lab · View results</summary><strong>' +
    title +
    '</strong><pre>' +
    trace +
    '</pre><p>' +
    reason +
    '</p><small>Disposable test clusters · PostgreSQL 18.7 and 19.0</small></details>'
  )
}
