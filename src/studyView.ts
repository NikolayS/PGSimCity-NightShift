import { filters, windows, Study } from './study'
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
      if (!s.step)
        return (
          panel(
            'Blue • 50 TiB / 45,000 TPS',
            'PG18 · system ID 7D2 · wal_level logical',
            '1 DB • slots, senders & workers checked • keys on all tables • no large objects',
          ) +
          prompt(
            'Keep blue serving. Choose a stopped spare and a pg_createsubscriber version. No time for a new copy.',
          ) +
          pick(
            s.targets.map((x, i) => 'Spare ' + (i + 1) + '<span>' + x + '</span>'),
            true,
          ) +
          toggles(['Freeze DDL on both sides'])[0] +
          row([18, 19].map((v) => key('convert', 'Convert with ' + v, v, selected)))
        )
      return (
        panel(
          'Green • logical subscriber',
          'PG18 · all tables ready',
          'No second table copy • blue still accepting orders',
        ) +
        prompt('Prepare green for pg_upgrade to 19. Choose what belongs in the change plan.') +
        toggles([
          'Copy the old io_workers setting',
          'Stage PostgreSQL 19 extension binaries',
          'Check subscription state and origins',
        ]).join('') +
        key('upgrade', 'Stop green only · run checked upgrade →')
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
          prompt('Allocate measured apply capacity. Changes keep coming while the subscriber catches up.') +
          rates('rate', [160, 240, 360], 'MiB/s', s.rate) +
          (s.rate
            ? '<p class="reading">' +
              (isFinite(s.seconds) ? s.seconds + ' s to target' : 'Backlog growing') +
              '</p>'
            : '') +
          key('apply', 'Run catch-up', -1, !!s.rate)
        )
      if (s.step === 1)
        return (
          panel(
            'Gateway • 45 orders/ms',
            'Fence estimate ' + s.fence + ' ms',
            'Includes drain, marker, sequence handoff and routing. Readers stay online.',
          ) +
          prompt(
            'Reserve a durable queue. Requests expire after 500 ms. Green has capacity to drain delayed work.',
          ) +
          rates('queue', [6000, 10000, 15000], 'slots', s.buffer) +
          key('fence', 'Fence writers · drain and verify last marker', -1, !!s.buffer)
        )
      return (
        panel(
          'Rehearsal • clock held',
          '18 fenced → 19 · ' + s.queued + ' orders waiting',
          'Last marker visible • balances match • sequence last_value<br>18 / ' +
            s.oldId +
            ' &nbsp; 19 / ' +
            (s.sync ? s.oldId : 120),
        ) +
        prompt('A sequence generates every new order ID. Keep the old writer fenced.') +
        key('refresh', 'ALTER SUBSCRIPTION … REFRESH SEQUENCES') +
        key('sync', 'Transfer source sequence state and verify on green', -1, !s.sync) +
        key('route', 'Switch traffic to green →')
      )
    case 2:
      return (
        panel(
          'pg_stat_activity • 120 s sample',
          'BufferContent · 0 hits',
          'Content alarm coverage · ' + s.coverage + ' samples' + scope(130, s.coverage),
        ) +
        prompt(
          'Build the new alarm. Select only the 19 replacements for the old LWLock / BufferContent event.',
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
        key('wire', 'Test against captured waits')
      )
    case 3:
      if (!s.step)
        return (
          panel(
            'Instrumented replay • counters',
            'p99 82 ms · same workload',
            'A separate debug trace maps events to blocks. Each gate writes its own counter.',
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
                (i === s.hot ? 58 + s.offset : i === (s.hot + 1) % 3 ? 2 : 1) +
                ' waits</span>',
            ),
            true,
          ) +
          key('trace', 'Trace selected block', -1, selected)
        )
      return (
        panel(
          'Layout replay • synthetic',
          'p99 ≤ 25 ms · extra WAL ≤ 16 MiB/s',
          'Keep exact totals with independent counter pages.',
        ) +
        pick(['1 page', '4 pages', '16 pages'], true) +
        cache +
        key('test', 'Benchmark layout', -1, selected) +
        key('deploy', 'Roll out tested layout', -1, selected && !!(s.probes & (1 << s.choice)))
      )
    case 4:
      return (
        panel(
          'Gate • passenger audit',
          'orders.id · 10 … 10009',
          'blocked.id · ' + s.gate + ', NULL &nbsp; / &nbsp; Expected 9,999 passengers',
        ) +
        prompt(
          'An unknown block entry carries no ban. Test a filter. Admit every valid ticket and keep the known ban.',
        ) +
        [
          'id NOT IN (SELECT id FROM blocked)',
          'id NOT IN (SELECT id FROM blocked WHERE id IS NULL)',
          'id NOT IN (SELECT id FROM blocked WHERE id IS NOT NULL)',
        ]
          .map((v, i) => key('query', v, i, true, i === s.choice))
          .join('') +
        cache +
        key('release', 'Open the gate', -1, selected)
      )
    case 5:
      return (
        panel(
          'Query Lab • PostgreSQL 19',
          'orders.id NOT IN (SELECT id FROM blocked)',
          'orders.id is a primary key. Unknowns now go to quarantine. blocked.id still allows NULL.',
        ) +
        prompt(
          'Run the baseline first. Find the smallest schema change that gives a hash anti join on this fixture.',
        ) +
        toggles([
          'Add an ordinary btree index',
          'Set blocked.id NOT NULL',
          'Raise the statistics target',
        ]).join('') +
        cache +
        row([key('explain', 'EXPLAIN'), key('plan', 'Save plan', -1, s.choice === s.flags)])
      )
    case 6:
      return (
        panel(
          'pg_stat_autovacuum_scores',
          'Worker 01 / ' + (s.step ? 'second' : 'first') + ' eligible table',
          'One database • no competing workers • stable snapshot',
        ) +
        prompt('Select the next table. Each entry shows score, eligibility and size.') +
        row(
          s.priority.map((score, i) => {
            const id = (i + s.offset) % 4
            return key(
              'select',
              ['fares', 'orders', 'passes', 'audit'][id] +
                ' · ' +
                score.toFixed(2) +
                '<span>' +
                ['vacuum · 2 TiB', 'analyze · 6 GiB', 'vacuum · 90 GiB', 'neither · disabled'][id] +
                '</span>',
              i,
              !(s.step && id === 1),
              s.choice === i,
            )
          }),
        ) +
        key('dispatch', 'Predict next worker visit', -1, selected)
      )
    case 7:
      return (
        panel(
          'autovacuum_max_parallel_workers',
          'Window 90 s · 2 workers available',
          '4 large eligible indexes • heap scan 40 s • serial index phases 120 s',
        ) +
        prompt(
          'Test the per-worker cap. Two additional slots are reserved for passenger queries. Keep within budget.',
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
          '510 GiB available after WAL reserve • 1 free repack slot • change spool 512 B/update',
        ) +
        prompt(
          'sales is partitioned. The logged leaf has a primary key and valid indexes. Select a 20 min window by update rate.',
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
          'USING INDEX with full sort',
        ]).join('') +
        key('build', 'Reserve a rewrite window →', -1, selected)
      )
    case 9:
      return (
        panel(
          'pg_stat_progress_repack • rehearsal',
          'Catch-up → ACCESS EXCLUSIVE',
          'Wait + final replay and swap ≤ 250 ms. Choose a bounded lock_timeout. 45 arrivals/ms. DDL scheduled.',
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
                  'old snapshot · lock 5 ms',
                  'fresh snapshot · lock 45 ms',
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
