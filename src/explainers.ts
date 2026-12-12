import type { Campaign } from './dialogue'
import { reading } from './reading'
import { labResult } from './studyView'

type Lesson = [title: string, evidence: string, why: string, trap: string, check: string]
// Keep the explanation independent of the random seed. Per-run results are on the report.
export const lessons: Record<Campaign, Lesson[]> = {
  pg19: [
    [
      'Why could the next ticket number repeat?',
      '18 standby → 18 subscriber → 19 subscriber',
      'The physical standby already had the data. With the tool and both servers on 18, pg_createsubscriber turned that spare into a logical subscriber. Upgrading the subscriber separately let the old writer keep serving while changes accumulated.',
      'A replicated order carries its ID. Generating that ID on blue does not advance the local sequence on green. Even PG19’s REFRESH SEQUENCES needs a publisher on 19 or newer. A zero backlog alone would have let the next sale reuse a number.',
      'Fence every old writer. Verify the last committed marker on green, reconcile data and sequence state, and only then route writes. Here the gateway absorbed a brief write pause. After new writes, switching back safely needs a return path.',
    ],
    [
      'Why did the pager go quiet?',
      'BufferShared · BufferShareExclusive · BufferExclusive',
      'PG18 grouped waits for access to buffer contents under LWLock / BufferContent. PG19 exposes the requested lock mode in three separate events under Buffer. The old filter went quiet while customers were still waiting.',
      'BufferCleanup waits for other pins to drain. BufferMapping protects the lookup from blocks to buffers and remains an LWLock. Counting either as content contention would send the crew chasing the wrong problem.',
      'Group samples by server version, wait type and event. A separate block trace identified the hot page here. Compare latency and extra WAL on the same workload before spreading writes.',
    ],
    [
      'How did one NULL stop 10,000 people?',
      '7 NOT IN (32, NULL)  →  unknown',
      'Seven differs from 32. Whether it differs from an unknown number is itself unknown. WHERE keeps only true results. The banned passenger fails outright and everyone else gets unknown.',
      'Removing the entire list would also admit the real ban. The station policy says an unknown ID cannot identify a banned passenger. That policy is why we can quarantine just the unknown entry.',
      'Check the actual admitted IDs first. Both integer keys in this lab are then constrained NOT NULL. PG19 can turn this eligible NOT IN into an anti join. For a large live table, PG18+ supports ADD CONSTRAINT gate_nn NOT NULL id NOT VALID. Bound the brief exclusive lock wait and commit promptly. Repair old violations, then VALIDATE CONSTRAINT gate_nn separately under SHARE UPDATE EXCLUSIVE. An ordinary index proves no such guarantee. Check the actual plan.',
    ],
    [
      'Why did the highest score lose?',
      'do_vacuum = false   ·   do_analyze = false',
      'PG19 exposes autovacuum priorities in pg_stat_autovacuum_scores. Our audit table kept accumulating changes with routine autovacuum disabled. It scored highly but neither job was due. Protection against transaction ID wraparound can still force work.',
      'Rank eligible work first. The order in the game assumes one available worker and a fixed snapshot. Real workers compete for resources and the data keeps changing.',
      'Time heap and index phases separately. Parallel autovacuum can share eligible index work across different indexes. It does not split this heap scan. The per-worker parallel cap defaults to zero and the global worker pool can further limit help.',
    ],
    [
      'Who blocked the last swap?',
      'copy → catch up → exclusive swap',
      'The native PG19 concurrent rewrite let sales continue for most of the copy. It still needed ACCESS EXCLUSIVE to finish. A dump with a read lock could delay that request, and later readers could queue behind it before the swap even started.',
      'A lock timeout limits waiting for a lock. It does not cap time holding it. Timing out at the end can waste the entire rewrite. There is also a visibility risk. An old snapshot that first reads this table after the swap can see zero rows.',
      'Check the target leaf and its replica identity, budget for indexes and captured changes, and defer competing DDL. Rehearse the final wait under load. When long readers routinely defeat the native swap, compare pg_repack. Its trigger log costs writes and space. It retries exclusive lock acquisition, but still needs exclusive windows at setup and swap. Protect readers with --no-kill-backend and rehearse the wait budget. No tool guarantees zero stalls.',
    ],
  ],
  rush: [
    [
      'Why was a reader blocking a reader?',
      'reader 88 → waiting DDL 91 → reader 94',
      'The reads were compatible. The schema change between them needed ACCESS EXCLUSIVE. Canceling that retryable change removed the queue ahead of the new reader. On the separate row conflict, the idle owner had to end the abandoned transaction.',
      'The LWLock samples tell a different story. Thousands of sessions touched many partitions, writers crowded one counter page, and excessive writing savepoints overflowed the subtransaction cache. Finding one long-running query would not explain all three.',
      'Check the wait type before acting. In these traces partition pruning reduced lock traffic, separate counter pages spread writes, and independent batches reduced lookups in pg_subtrans. Measure each change against its own wait event.',
    ],
    [
      'Why clean one table and rewrite another?',
      'dead tuple trigger ≈ base + scale factor × estimated rows',
      'The PG18 update and delete threshold is capped when the maximum is enabled. Our trigger had to leave time for the previous cycle to finish and for another worker to arrive. Becoming eligible does not guarantee an immediate start.',
      'Ordinary vacuum makes eligible space reusable. Scattered holes in the second table still occupied disk. The pg_repack extension builds replacement files and uses a trigger to log concurrent changes. Its mechanics differ from native PG19 REPACK.',
      'Allow room for replacement data, indexes, change log and WAL. Check the table has a suitable key. With backend termination disallowed, wait for the reader or retry in another window. Check disk use, rows and indexes after the swap.',
    ],
    [
      'Why could a faster copy hurt sales?',
      'net catch-up rate = apply rate − incoming changes',
      'The PG17 writer and the initial copy competed for I/O. A slow copy stretched the time the slot had to retain WAL. A very fast one ate the latency budget. Green on PG18 needed a prepared schema and throughput left over to catch up.',
      'At equal apply and incoming rates, the existing backlog never drains. At 45,000 requests per second, a 100 ms pause adds 4,500 requests to the gateway queue. Those rates are assumptions of this exercise.',
      'Test under load. Monitor slot retention and available disk. Fence the original writer, verify the final committed marker, check sequence state and route to one writer. No simulated requests were rejected, but the queue still introduced latency.',
    ],
  ],
  recovery: [
    [
      'How did a damaged backup pass?',
      'sample → manifest → restore → replay → business checks',
      'The spot check only read a few rows. The damaged object was elsewhere. For a supported physical backup, pg_verifybackup compares files against the backup manifest and can check required WAL. The game models this with a damaged object.',
      'A matching checksum does not show that the entire server can recover to the requested time. A later gap in the WAL archive could still strand recovery before the target.',
      'Restore a separate copy in isolation. Replay through the intended target and compare transactions around the cutoff with independent records. Keep the original backup and archive intact.',
    ],
    [
      'Why was a clean startup still unsafe?',
      '4 receipts found  ≠  4 correct fares',
      'A forced WAL reset can leave partial transactions in the data. The simulated kiosk opened and all four IDs were present, yet one amount disagreed with the signed journal. Startup only established that this copy could be read.',
      'Prefer a verified backup and intact WAL. A reset is a last resort for salvage. A matching-major dry run only previews metadata. It cannot certify that any resulting data will be consistent.',
      'Keep the original sealed. The lab extracts from an isolated disposable copy with no new application writes. Check IDs, amounts and cross-table invariants independently in a fresh cluster. Never serve the reset copy.',
    ],
    [
      'Can an index remember a lost passenger?',
      'visibility damage ≠ damaged row contents',
      'One tuple still contained a valid booking but its visibility information was unusable. Another had damaged contents. The lab supplied independent evidence of each condition. A real damaged page may offer no such certainty.',
      'pg_surgery acts blindly. Freezing can expose data that should be invisible. Marking a tuple dead can leave an index inconsistent. Neither operation reconstructs lost bytes. A wrong move here means discarding the entire clone.',
      'Prefer a clean restore. For this isolated salvage, compare exported IDs and contents with the signed manifest. Reconstruct the missing booking from that independent record, rebuild constraints on a fresh table and check uniqueness as well as counts.',
    ],
  ],
  classic: [
    [
      'Why didn’t canceling checkout help?',
      'waiting session → pg_blocking_pids → holder',
      'Checkout was a customer in the queue. Canceling it would leave the lock in place for everyone behind it. The trace identified the actual holder and the owner confirmed the edit could be discarded.',
      'The holder was idle in a transaction. There was no active query to cancel. A rollback from a different connection would end that connection’s own transaction.',
      'Here the owner could roll back in the original session. Recheck the queue and an actual checkout afterward. Real lock trees may have multiple blockers, including sessions still waiting themselves.',
    ],
    [
      'Why couldn’t vacuum remove dead rows?',
      'old snapshot released → cleanup horizon advances',
      'The report had already read data inside a repeatable-read transaction. Even while idle, it could still see row versions that newer transactions no longer needed. Cleanup had to preserve them.',
      'A smaller vacuum threshold only schedules work earlier. It cannot make those versions safe to remove. An old session alone is also weak evidence. Check transaction and snapshot information.',
      'The owner confirmed the abandoned transaction. Once it ended, the horizon moved. If it stays pinned, check other sessions, prepared transactions, replication slots and standby feedback. Reusable space need not shrink the file.',
    ],
    [
      'Why did four megabytes work?',
      'sort 3 MiB   ·   hash 6 MiB   ·   multiplier 2',
      'Each sort can use its own work_mem budget. A hash can use work_mem multiplied by hash_mem_multiplier. At 4 MiB, this example allows 8 MiB per hash. It was the smallest tested setting that kept all modeled operations off disk.',
      'Several operations, workers and sessions can allocate memory at once. A large global setting could turn one report’s improvement into memory pressure for everyone.',
      'Compare the same plan and workload. Check sort methods, hash batches and temporary I/O while work is still completing. SET LOCAL lasts for the current transaction. The game adjusts its fixed workload to demonstrate the effect.',
    ],
    [
      'Why did a remote failure fill local disk?',
      'completed WAL → archive retry → retained segments',
      'The archive destination rejected uploads. PostgreSQL needs successful archival before those completed segments can be recycled normally. The backlog grew on the primary even though the problem was at the destination.',
      'Skipping a segment or falsely reporting success can break the recovery chain. The failure count is cumulative. Repairing access will not erase its history.',
      'Check the destination, a new successful upload, the pending queue and local free space. Other retention causes can coexist. Only a restore drill can test whether the backup and archived WAL get you to the intended point.',
    ],
    [
      'Why was the train late after arrival?',
      'local backlog = received and flushed LSN − replay LSN',
      'The standby had already received and flushed changes that its replay process had not applied. The gap between those two log positions grew. Reconnecting the receiver would leave that work waiting.',
      'The difference measures bytes on this standby. It does not tell you the primary’s current position or how many seconds the standby trails it. A quiet primary can also make the last replayed transaction look old.',
      'After restoring replay capacity, sample both positions again. Check that replay advances and the gap narrows. For the full path, also compare current, sent, written, flushed and replayed positions on the same timeline.',
    ],
  ],
}

const earned = new Set<string>()
const storageKey = (route: Campaign, index: number) => 'nightshift.explainer.v1.' + route + '.' + index
export function unlock(route: Campaign, index: number) {
  const key = storageKey(route, index)
  earned.add(key)
  try {
    localStorage.setItem(key, '1')
  } catch {
    /* Session-only when storage is unavailable. */
  }
}
export function unlocked(route: Campaign, index: number) {
  const key = storageKey(route, index)
  if (earned.has(key)) return true
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
export function explainer(route: Campaign, index: number, archive = false) {
  const [title, trace, why, trap, check] = lessons[route][index]
  const links = reading[route][index]
    .map(
      ([category, label, url]) =>
        '<a href="' +
        url +
        '" target="_blank" rel="noopener noreferrer"><span>' +
        category +
        '</span><strong>' +
        label +
        '</strong><i aria-hidden="true">↗</i></a>',
    )
    .join('')
  return `<details class="explainer">
   <summary><span>Read explainer</span><strong>${title}</strong></summary>
   <article><div class="caseTrace">${trace}</div><p>${why}</p>
   <h4>The catch</h4><p>${trap}</p>
   <h4>How to verify</h4><p>${check}</p>
   ${archive && route === 'pg19' ? labResult(index) : ''}
   <h4>Further reading &amp; listening</h4><div class="caseLinks">${links}</div>
   </article></details>`
}
