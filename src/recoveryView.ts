import { fmtLsn } from '../upstream/src/core/util'
import { studyView } from './studyView'
import { waits, factors, rates, applies, repackReserve } from './operations'
import { Recovery, tools } from './recovery'
import { changeMiBPerSecond, decodedKiB, orderRate, walKiB, writeRate, writeSlots } from './workload'

const hex = (n: number) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0')
const money = (n: number) => '$' + (n / 100).toFixed(2)
function key(action: string, label: string, index = -1, enabled = true, selected = false) {
  return `<button type="button" data-op="${action}" data-n="${index}" ${enabled ? '' : 'disabled'} ${selected ? 'aria-pressed="true"' : ''}>${label}</button>`
}
function backup(r: Recovery) {
  if (r.phase) {
    const check = r.reports[r.chosen].verified!
    return `<div class="instrument"><small>Sealed copy ${r.activeCopy} &nbsp; / &nbsp; PITR</small>
   <b>Manifest ${hex(check.manifest)} &nbsp; ✓</b>
   <div class="segments">${'<i></i>'.repeat(13)}</div>
   Target 2 s before the test • cutoff record ${fmtLsn(check.lsn)}</div>
   <p>Which action demonstrates that this backup can reach the target again?</p>
   ${key('trust', 'Release on the strength of the digest')}
   ${key('replay', 'Repeat the isolated restore, replay WAL and check rows')}
   ${key('reset', 'Skip replay with pg_resetwal')}`
  }
  return `<p>One copy has changed since backup. Run both restore drills, compare the digests and carry the intact copy to the archive.</p>
 <div class="labGrid">${r.reports
   .map(
     ({ smoke, verified }, i) => `<section>
 <small>Backup ${i ? 'B' : 'A'}</small>
 <div class="digests">Manifest <b>${verified ? hex(verified.manifest) : '········'}</b>Object <b>${verified ? hex(verified.object) : '········'}</b></div>
 ${key('smoke', smoke ? (smoke.pass ? '✓ Rows found' : 'No rows') : 'Test rows', i, !smoke)}
 ${key('verify', verified ? (verified.bytes / 2 ** 30).toFixed(1) + ' GiB read' : 'Check manifest', i, !!smoke && !verified)}
 ${key(
   'take',
   'Carry ' + (i ? 'B' : 'A') + ' →',
   i,
   r.reports.every((c) => !!c.verified),
 )}
 </section>`,
   )
   .join('')}</div>
 <p class="hint">One row per table can miss damaged bytes. This drill models one object digest per backup. Compare it with the trusted manifest.</p>`
}

function wal(r: Recovery) {
  if (r.phase) {
    if (!r.imported)
      return `<div class="instrument"><small>Logical export &nbsp; / &nbsp; 04 receipts</small>
     <b>Reset clone offline</b>Original preserved • clean storage available</div>
     <p>Start with a new cluster. Verify the rebuilt data against the ferry office’s signed records.</p>
     ${key('rebuild', 'Run initdb and restore the export')}`
    return `<p>Four receipts out, four back in. One amount is wrong. Select it to recover the signed value in the new cluster.</p>
   <div class="ledger"><div><span>Receipt</span><span>Restored</span><span>Signed</span></div>
   ${r.rows.map((row, i) => key('receipt', `<span>#${row.id}</span><span>${money(row.cents)}</span><span>${money(r.receipts[i].cents)}</span>`, i, true, r.selected === i)).join('')}</div>
   ${key('audit', 'Restore selected amount and audit all four', -1, r.selected !== -1)}`
  }
  if (r.reset)
    return `<div class="instrument"><small>Simulation &nbsp; / &nbsp; Reset complete</small><b>Clone B accepts connections</b>App fenced • transaction consistency unknown</div>
 <p>Startup succeeded after the forced reset. What do you do immediately?</p>
 ${key('open', 'Point the ferry kiosks at Clone B')}
 ${key('patch', 'Correct suspect amounts on Clone B')}
 ${key('dump', 'Dump immediately without changing data, then stop Clone B')}`
  return `<div class="instrument"><small>Ferry sales &nbsp; / &nbsp; PostgreSQL 18</small>
 <b>Startup failed · checkpoint WAL corrupt</b>
 Unclean stop • control file readable • original sealed</div>
 ${
   !r.inspected
     ? `<p>Dispatch wants the last receipts. Check the ordinary recovery paths first.</p>${key('restore', 'Inspect replicas, backups and archived WAL')}`
     : `<p>No standby, usable backup or replacement WAL survives. Salvage approved on an isolated copy only. All servers are stopped. Pick the data directory and utility.</p>
 <div class="labGrid three">${tools.map((t, i) => key('host', t.label + '<span>Tool PG' + t.version + '</span>', i, true, r.host === i)).join('')}</div>
 ${
   !r.reviewed
     ? key('dry', 'Preview changes · pg_resetwal --dry-run', -1, r.host >= 0)
     : `<pre>Clone B / PG18 • dry run • no changes
First proposed WAL segment
000000010000000000000003</pre>
 <p class="hazard">A forced reset rewrites pg_control and replaces the local WAL. It may leave partial transactions. Never serve this clone.</p>
 ${key('reset', 'Simulate forced pg_resetwal on Clone B')}`
 }`
 }`
}

function surgery(r: Recovery) {
  if (r.phase) {
    const ticket = ({ id, seat }: Recovery['manifest'][number]) => id + ' / ' + seat
    return `<div class="instrument"><small>Heap export &nbsp; / &nbsp; Booking ID and seat</small><b>${r.extracted.map(ticket).join('  ·  ')}</b>Source indexes are untrusted after surgery.</div>
   <p>Compare IDs and seats with the signed manifest below. Select the missing entry to reconstruct in a fresh table and confirm against the surviving ticket.</p>
   <div class="labGrid three">${r.manifest.map((row, i) => key('booking', ticket(row), i, true, r.selected === i)).join('')}</div>
   ${key('validate', 'Restore booking, build primary key and reconcile', -1, r.selected >= 0)}
   ${key('index', 'Just reindex the operated table')}`
  }
  const t = r.page[r.selected]
  const tid = (i: number) => '(' + r.block + ',' + (i + 1) + ')'
  const info = t
    ? t.damage === 'visibility'
      ? 'Damaged xmin. Payload intact. Independent audit confirms commit and no later update or delete.'
      : t.damage === 'payload'
        ? 'Unreadable tuple body. The only surviving paper ticket and signed manifest cover this booking.'
        : 'Visible and intact. This booking can already be exported.'
    : 'Select a physical slot to inspect the evidence. A CTID identifies one row version and can change.'
  return `<div class="instrument"><small>pg_surgery &nbsp; / &nbsp; Isolated clone ${r.discarded + 1}</small>
 <b>public.passengers · block ${r.block}</b>
 No backup • original sealed • writable heap • page readable<br>No competing sessions. Inspection ends before surgery to release buffer pins.
 </div>
 <p>Five passengers’ full details survive only here. Recover the committed row. Discard only the irretrievable tuple. These blind changes risk further corruption and survive ROLLBACK.</p>
 <div class="labGrid three pageSlots">${r.page.map((p, i) => key('slot', tid(i) + '<span>' + (p.state !== 'used' ? p.state : p.damage === 'none' ? 'readable' : 'inspect') + '</span>', i, p.state === 'used' && !r.spoiled, r.selected === i)).join('')}</div>
 ${
   r.spoiled
     ? key('discard', 'Discard clone and recopy the sealed original')
     : r.ready
       ? `<p>One line pointer is dead. One tuple is frozen. The index may disagree with the heap. Extract the surviving rows.</p>${key('extract', 'Export five bookings by heap scan')}`
       : `<p class="hint">${t ? '<strong>CTID ' + tid(r.selected) + '</strong> &nbsp; ' : ''}${info}</p>
 <div class="labGrid">${key('freeze', 'heap_force_freeze<span>Override visibility</span>', -1, !!t)}${key('kill', 'heap_force_kill<span>Mark pointer dead</span>', -1, !!t)}</div>`
 }`
}
export function recoveryView(r: Recovery, guided = r.pg19 && r.index === 0) {
  const body = r.pg19
    ? studyView(r.study, r.index, r.phase, guided)
    : r.rush
      ? rushView(r)
      : r.index === 0
        ? backup(r)
        : r.index === 1
          ? wal(r)
          : surgery(r)
  return `<div id="recovery">
  <div class="steps">${Array.from({ length: r.single ? 2 : 2 * r.list.length }, (_, i) => '<i class="' + (i < (r.single ? 0 : r.index * 2) + r.phase ? 'clear' : i === (r.single ? 0 : r.index * 2) + r.phase ? 'active' : '') + '"></i>').join('')}</div>
  ${body}
  ${r.error ? '<p class="note" role="alert">' + (r.freePreview ? 'Free preview · ' : guided ? 'Try again · ' : r.shielded ? 'Relay used · ' : '−25 · ') + r.error + '</p>' : ''}
  <div class="meta">${r.pg19 ? 'PG19 simulation' : r.rush ? 'Workload model' : r.index === 0 ? 'PGSimCity restore drill' : 'PG18 simulation'} · ${r.score} pts</div>
 </div>`
}
function rushView(r: Recovery) {
  const m = r.ops
  const instrument = (a: string, b: string, c: string) =>
    `<div class="instrument"><small>${a}</small><b>${b}</b>${c}</div>`
  const picks = (op: string, opts: string[], active: number) =>
    '<div class="labGrid ' +
    (opts.length === 3 ? 'three' : '') +
    '">' +
    opts.map((x, i) => key(op, x, i, true, i === active)).join('') +
    '</div>'
  if (r.index === 0) {
    const w = waits[m.round]
    return (
      `<small>PG18 · Pressure wave ${m.round + 1} / 5 &nbsp; · &nbsp; ${w.event}</small><pre>${w.trace}</pre><p>${w.clue}</p>` +
      w.options.map((label, i) => key('respond', label, i)).join('') +
      (m.round ? '<p class="hint">Last wave · ' + waits[m.round - 1].why + '</p>' : '')
    )
  }
  if (r.index === 1 && !r.phase) {
    return (
      instrument(
        'PG18 / orders · 100M rows',
        '5,000 dead versions per second',
        'No pinned snapshots · autovacuum on · 60 s cleaning cycle',
      ) +
      '<p>Choose autovacuum_vacuum_scale_factor on orders. Target eligibility in 60–140 s from clean. Assume stable reltuples, no inserts, no wraparound pressure.</p><pre>Threshold ≈ 50 + factor × 100M\nCap 100M · estimate must exceed threshold</pre>' +
      picks('factor', factors.map(String), m.factor) +
      '<p class="hint">' +
      (m.factor < 0
        ? 'Select a factor to preview the threshold.'
        : Math.round(m.limit).toLocaleString('en-US') +
          ' rows · ' +
          Math.ceil(m.trigger) +
          ' s to eligibility (rounded up). Worker scheduling may be later.') +
      '</p>' +
      key('tune', 'Apply to orders and monitor', -1, m.factor >= 0)
    )
  }
  if (r.index === 1) {
    const stages = [
      'Setup window open',
      'Copy and rebuild indexes',
      'Report blocks final swap',
      'Report finished · lock available',
    ]
    return (
      instrument(
        'pg_repack · installed / matching versions',
        stages[m.repack],
        '1 TiB incl. indexes · nondeferrable PK · ' + m.space + ' TiB free',
      ) +
      [
        '<p>Compact scattered holes during live writes. Budget twice the total size plus 0.6 TiB headroom. No DDL or cancellations. Setup and swap each require ACCESS EXCLUSIVE.</p>' +
          key(
            'space',
            m.space < repackReserve ? 'Reserve 1.2 TiB more space' : 'Space reserved',
            -1,
            m.space < repackReserve,
          ) +
          key('run', 'Run pg_repack · --no-kill-backend · bounded wait') +
          key('vacuum', 'Use ordinary VACUUM instead'),
        '<p>Setup finished. A report starts during the copy. A trigger logs writes while pg_repack builds the replacement table.</p>' +
          key('wait', 'Finish copying, rebuild indexes and catch up'),
        '<p>pg_repack is requesting its final lock. A report holds AccessShareLock for another 3 s. The no-kill wait budget is 10 s. Predict the outcome.</p>' +
          key('swap', 'It swaps immediately') +
          key('retry', 'It waits for the report, then replays the tail'),
        '<p>The report ended within budget. The lock retry succeeded. pg_repack replayed the tail under ACCESS EXCLUSIVE.</p>' +
          key('swap', 'Verify the automatic swap, cleanup and row checks'),
      ][m.repack]
    )
  }
  if (m.migration === 0)
    return (
      instrument(
        'Major upgrade · 50 TiB',
        `PG17 → PG18 · ${writeRate}`,
        'Goal · zero rejections · 500 ms queue wait limit',
      ) +
      `<p>Blue handles ${orderRate} at peak. Seat holds and inventory updates make up the other writes. One gateway handles all writes. Green starts empty with one subscription.</p>` +
      key('upgrade', 'Stop blue for an in-place pg_upgrade') +
      key('prepare', 'Prepare green for logical replication and verify coverage')
    )
  if (m.migration === 1)
    return (
      instrument(
        'Logical copy · PG18 subscriber',
        'Schema + extensions ready · DDL frozen',
        'Keys and publications checked · no large objects or unlogged data · logical WAL enabled',
      ) +
      `<p>Budget ${walKiB} KiB of WAL per write transaction on average at ${writeRate}. Assume all WAL retained during copy and slots advance during catch-up. WAL reserve 8 TiB. Source I/O ceiling 2.5 GiB/s.</p>` +
      picks(
        'rate',
        rates.map((x) => x + ' GiB/s'),
        m.rate,
      ) +
      '<p class="hint">' +
      (m.rate < 0
        ? 'Select measured throughput.'
        : (m.copy.seconds / 3600).toFixed(2) +
          ' h copy · ' +
          m.copy.retained.toFixed(2) +
          ' TiB WAL budgeted') +
      '</p>' +
      key('copy', 'Seed green while blue serves orders', -1, m.rate >= 0)
    )
  if (m.migration === 2)
    return (
      instrument(
        `Apply capacity / ${writeRate}`,
        (m.copy.backlog / 2 ** 20).toFixed(2) + ' TiB pending',
        `${decodedKiB} KiB decoded per write transaction · ${changeMiBPerSecond.toFixed(2)} MiB/s in`,
      ) +
      '<p>Initial copies complete. Assume no apply during copy. Real table sync can overlap. Bring the backlog down to 16 MiB in 24 hours.</p>' +
      picks(
        'apply',
        applies.map((x) => x + ' MiB/s'),
        m.apply,
      ) +
      '<p class="hint">' +
      (m.apply < 0
        ? 'Apply must outpace incoming changes.'
        : m.spare <= 0
          ? 'Lag rising'
          : (m.drain / 3600).toFixed(1) + ' hours to catch up') +
      '</p>' +
      key('drain', 'Run catch-up and verify the subscriber', -1, m.apply >= 0)
    )
  if (m.migration === 3)
    return (
      instrument(
        'Rehearsal / blue still writing',
        `16 MiB to drain · ${writeRate}`,
        '150 ms fixed + final apply · 500 ms queue limit',
      ) +
      '<p>Queue all writes, one slot per transaction. Requests are idempotent. Green drains faster than arrivals. Pause includes marker, checks, sequence sync and routing. Arrivals use the unrounded duration.</p>' +
      '<div class="labGrid">' +
      writeSlots
        .map((q) => key('buffer', q.toLocaleString('en-US') + ' slots', q, true, m.queue === q))
        .join('') +
      '</div>' +
      '<p class="hint">' +
      m.fenceLabel +
      ' projected · ' +
      m.pending.toLocaleString('en-US') +
      ' writes</p>' +
      key('switch', 'Route immediately') +
      key('fence', 'Rehearse writer fence, drain and final marker', -1, m.queue > 0)
    )
  return (
    instrument(
      'Cutover rehearsal · virtual time paused',
      'Blue fenced · last commit visible on green',
      m.migration === 4
        ? 'bigint · last_value · is_called true · CACHE 1<br>Blue ' +
            m.blueSequence.toLocaleString('en-US') +
            ' / green 5,000,000,000'
        : 'Sequence synced · data checks passed',
    ) +
    '<p>Only ticket orders advance this sequence, once per order. All tables ready. Apply stopped after the marker. A simple return to Blue requires Green to stay fenced with no new application writes.</p>' +
    key('sync', 'Synchronize sequence state and verify green', -1, m.migration === 4) +
    key('switch', 'Execute rehearsed cutover and drain queue')
  )
}
