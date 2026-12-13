import { preflight } from './consoleCases'
import { filters } from './scanner'
import { leafRate, orderRate, orderSlots } from './workload'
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
 ${wait} ms waiting · ${hold ? hold + ' ms ACCESS EXCLUSIVE' : 'rewrite aborted'} · ${fmt(s.delayedQueries)} queries delayed</div>`
}
export function studyView(s: Study, job: number, phase: number, guided = false) {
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
          (s.matchedSpare ? handoff(0) : '') +
          panel(
            `pg_createsubscriber · ${orderRate} peak`,
            'Blue · PG18 · ID 7D2',
            s.matchedSpare
              ? 'wal_level = logical · Stopped physical standby · 50 TiB in place'
              : 'Keep Blue online. Which spare already has its 50 TiB?',
          ) +
          (s.matchedSpare
            ? ''
            : prompt(
                (guided ? '3 / 3 · ' : '') +
                  'Pick a spare to compare with Blue. Match PG18, physical standby and ID 7D2. IDs are shortened. Inspection is free.',
              )) +
          pick(
            s.targets.map((x, i) => {
              const checked = !!(s.inspected & (1 << i))
              const fields = x.split(' · ')
              const match = fields.map((v, j) => v === ['18', 'physical', '7D2'][j])
              const icon = checked ? (match.every(Boolean) ? '✓ ' : '× ') : ''
              const parts = fields.map((v, j) => {
                const text = (j === 0 ? 'PG' : '') + v
                return checked
                  ? '<em class="' + (match[j] ? 'equal' : 'diff') + '">' + text + '</em>'
                  : text
              })
              return (
                '<kbd>' +
                (i + 1) +
                '</kbd> ' +
                icon +
                'Spare ' +
                (i + 1) +
                '<span>' +
                parts.join(' · ') +
                '</span>'
              )
            }),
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
              : '<p class="reading">✓ All three match. No initial copy needed. WAL retention, slots, senders and workers checked. Freeze DDL next. Logical replication won’t copy schema changes.</p>' +
                toggles(['Freeze schema changes (DDL) on Blue'])[0] +
                (s.flags & 1
                  ? (s.dryRun
                      ? ''
                      : prompt(
                          'Preview on Green. Match the binary to both servers. Conversion ends physical replication on this spare.',
                        )) +
                    '<pre class="command">' +
                    preflight +
                    '</pre>' +
                    (s.dryRun
                      ? '<p class="reading" id="dryResult">Dry run ✓ · Still a physical standby. Without --dry-run the tool creates a publication and slot on Blue, promotes Green and sets up its subscription. Keep another standby for failover.</p>'
                      : key('preflight', 'Preview pg_createsubscriber --dry-run · Free')) +
                    row([18, 19].map((v) => key('convert', 'Convert · PG' + v + ' pg_createsubscriber', v)))
                  : ''))
        )
      }
      return (
        handoff(1) +
        panel(
          'pg_createsubscriber ✓ · Green stopped',
          'PG18 physical standby → PG18 logical subscriber',
          'No initial table copy. All durable tables logged, keyed, published and ready. No large objects. Green’s old and new data directories share a clone-capable file system.',
        ) +
        prompt(
          'Use PG19’s pg_upgrade on Green. Choose both checks. PG19 replaces io_workers with io_min_workers and io_max_workers for io_method = worker.',
        ) +
        toggles([
          'Carry over the old io_workers setting',
          'Stage matching PG19 extension binaries',
          'Verify table states and replication origin capacity',
        ]).join('') +
        key(
          'upgrade',
          'Run pg_upgrade --check --clone, then upgrade with --clone and start Green →',
          -1,
          !!s.flags,
        )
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
            'Reduce pending logical changes to ' +
              s.tail +
              ' MiB within 600 s. Slot retention checked separately.' +
              scope(96, s.lag),
          ) +
          (s.surge.state === 'lost'
            ? prompt(s.surge.summary + ' Retry outside or run the steady workload here.')
            : s.surge.state === 'running'
              ? prompt(
                  'Field rehearsal paused. Return to the street to finish or use the steady workload below.',
                )
              : '') +
          prompt(
            'All tables together add 180 MiB/s, including bulk imports. Pick a replay speed that clears the backlog in ten minutes.',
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
            `Ticket gateway • ${orderRate}`,
            'Fence estimate ' + s.fence + ' ms',
            '150 ms for drain, marker, final checks, ID handoff and routing + ' +
              s.tail +
              ' MiB at ' +
              s.rate +
              ' MiB/s. Readers stay online.',
          ) +
          prompt(
            'Other writers pause first. Queue ticket orders for the fence. Round up to whole orders. Green drains the queue within the 500 ms deadline.',
          ) +
          rates('queue', orderSlots, 'slots', s.buffer) +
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
          'Writes paused · clock held · ' + fmt(s.queued) + ' orders waiting',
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
          'pg_stat_activity · samples over 120 s',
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
          'Replace the retired PG18 rule. Select only current PG19 content lock events. Test combinations freely before submitting.',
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
          'Lab copy · orders.id is a primary key. The NULL row was quarantined. Start with nullable blocked.id. PG18 used a hashed subplan both before and after SET NOT NULL.',
        ) +
        prompt(
          'Run EXPLAIN with no changes first. Find the smallest schema change that gives a hash anti join on this fixture.',
        ) +
        (s.probes & 1
          ? toggles([
              'Add a B-tree index on blocked.id',
              'Test NOT NULL on blocked.id · lab copy',
              'Raise the statistics target and ANALYZE blocked',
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
          'One database · one worker · fixed scores and eligibility · no wraparound. A real worker can see newer stats than this view.',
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
          'sales is partitioned. Its logged heap leaf uses a nondeferrable primary key as replica identity. All indexes valid. PG19 can track about 104 million updated or deleted rows. Pick a 20-minute window. Rates count distinct rows changed by batch updates.',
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
              ? 'pg_repack done · separate native REPACK (CONCURRENTLY) test'
              : 'Swap complete · separate REPACK (CONCURRENTLY) test',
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
          'REPACK (CONCURRENTLY) · pg_stat_progress_repack',
          'Catch-up → ACCESS EXCLUSIVE',
          `Wait + hold ≤ 250 ms. Require a positive lock_timeout per acquisition and a clear launch. No old XIDs delay initialization. ${leafRate} on sales_dec. DDL scheduled.`,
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
                  'old snapshot before rewrite · 5 ms lock wait',
                  'fresh snapshot after swap · 45 ms lock wait',
                ][k] +
                '</span>',
              i,
              true,
              s.choice === i,
            ),
          ),
        ) +
        rates('timeout', [0, 30, 150], 'ms', s.step ? s.rate : -1) +
        row(toggles(['Restart report after swap', 'Defer DDL'])) +
        timeline(s) +
        cache +
        key('rehearse', 'Rehearse rewrite and cut over', -1, selected && !!s.step)
      )
    default:
      return ''
  }
}
