import type { Campaign } from './dialogue'

// Stop one unlocks before the second puzzle. Don't give away the next decision.
// Hard dispatches are independent drills. Describe their evidence explicitly so
// these notes still make sense on a later visit with a different difficulty.
type Note = [headline: string, question: string, explanation: string, verify: string, hard: string]
export const notes: Record<Campaign, Note[]> = {
  pg19: [
    [
      'Green is running 19',
      'Why convert the spare on 18 first?',
      'Blue and its physical standby shared a system identifier and a major version. The matching pg_createsubscriber utility used the data already on the standby. After conversion we could upgrade that subscriber separately with pg_upgrade while Blue kept taking orders. Our 50 TiB scenario assumes a filesystem that supports --clone and enough space as the copies diverge.',
      'Check the tool and both server versions, the system identifier and the dry run. Verify the real conversion and upgrade logs too. A preview cannot guarantee either operation will finish.',
      'Unlogged table contents are not replicated to a physical standby. The cache’s rows are also outside the publication. Rebuild it from verified orders at handoff. Coordinate the rename separately because logical replication does not send schema changes.',
    ],
    [
      'Three signals restored',
      'What did the old alert miss?',
      'PG18 reported LWLock / BufferContent. In PG19 the Buffer wait type distinguishes BufferShared, BufferShareExclusive and BufferExclusive. The old filter could return zero while every ticket desk was waiting.',
      'Compare pg_wait_events on each major version, then sample pg_stat_activity. An event identifies the kind of wait. Identifying a particular page takes additional instrumentation.',
      'A large BufferCleanup count belongs in a separate investigation. A cleanup operation needs other pins on that buffer to drain. BufferMapping is an LWLock protecting the block lookup.',
    ],
    [
      '9,999 passengers cleared',
      'Why keep the real ban?',
      'The listed passenger matched a known ban. For every other passenger the comparison with the unknown ID left NOT IN unknown. WHERE drops both false and unknown. Removing only the unidentified entry follows this station’s policy.',
      'Test a banned ID, a known good ID and a NULL in isolation. Compare the actual admitted IDs. A count alone could hide a swapped passenger.',
      'The live table had no validated proof and 17 old NULLs. On PG18 and later, add a named NOT NULL constraint as NOT VALID and commit promptly. This still requires ACCESS EXCLUSIVE and enforces new row versions. Repair the old rows, then validate separately under SHARE UPDATE EXCLUSIVE. Combining both steps would keep the stronger lock during the scan.',
    ],
    [
      'Two jobs dispatched',
      'Why skip the top score?',
      'In the PG19 score view a table can have a high score with both do_vacuum and do_analyze false. Routine autovacuum was disabled on this audit table. The exercise ranks only eligible entries for one available worker.',
      'Read the flags and scores together in pg_stat_autovacuum_scores. Check again after the worker runs. Concurrent work, changing statistics and wraparound protection can change the outcome.',
      'A per-vacuum cap of two reserves no workers. All eight global parallel slots were in use. Budget for the leader alone, then benchmark the eligible index phases with spare capacity.',
    ],
    [
      'Leaf selected for rewrite',
      'Why inspect the leaf downstairs?',
      'Native PG19 REPACK (CONCURRENTLY) needs one eligible table. The partitioned parent, REPLICA IDENTITY NOTHING and REPLICA IDENTITY FULL fail this test. The selected leaf has a usable primary key with default replica identity. Live changes must be captured during the rewrite.',
      'At 26,000 updates/s for 1,200 seconds, 31.2 million changes at 512 bytes add 14.9 GiB. With the new heap and indexes, 494.9 GiB fits the 510 GiB budget. At 80,000/s the estimate is 525.8 GiB. At 110,000/s the 132 million updates also exceed PG19’s tracking limit of about 104 million updated or deleted rows. The rates and bytes per update are scenario assumptions.',
      'In this drill a 200 ms timeout on the final ACCESS EXCLUSIVE request loses the native copy. A 90 s wait lets a 60 s reader stall later arrivals. With setup clear, sufficient disk and a drainable trigger log, pg_repack can retry just the lock. The 90 s no-kill budget covers the reader here. Each attempt can still block traffic. Real queues need not drain between attempts.',
    ],
  ],
  rush: [
    [
      'Both lock queues cleared',
      'Why did two queues need different fixes?',
      'An earlier ACCESS EXCLUSIVE request kept a later reader waiting behind a compatible reader. Canceling that retryable DDL removed the obstruction. At seat 14 an open transaction still owned the conflicting change. Its owner rolled back the abandoned edit.',
      'Follow pg_blocking_pids from the waiter and compare granted and waiting entries in pg_locks. A row conflict can surface as a transaction ID wait.',
      'The migration in session 84 could be retried. Removing it let reader 92 proceed while session 71 stayed connected. Canceling an idle session’s last statement cannot end its transaction.',
    ],
    [
      'Orders threshold tuned',
      'When does cleanup become eligible?',
      'For this PG18 update and delete workload the threshold is 50 plus 0.005 times 100 million estimated rows. At 5,000 dead versions per second, the estimate passes 500,050 just after 100 seconds. That fits this crew’s window.',
      'Check the configured cap, table overrides, estimated row count and dead tuples. Worker availability can delay the start. Inserts and wraparound can trigger vacuum independently.',
      'Incoming log traffic exceeded replay by 4 MiB/s. Throttling to 16 MiB/s with replay at 28 MiB/s gives 12 MiB/s to drain existing changes. Actual apply throughput varies.',
    ],
    [
      'Initial copy complete',
      'Why was the fastest copy a bad bet?',
      'Blue still had to sell tickets. A short copy reduced the modeled WAL retention window but the fastest option exceeded the measured I/O ceiling. The middle rate fit both constraints.',
      'Check source latency, available disk and each slot’s restart_lsn. The game budgets a full copy interval. Actual table synchronization and apply can overlap, and retained WAL differs from decoded changes.',
      'In the rollback drill Green already accepted 42 sales. Without a return stream, fencing Green and reconciling those transactions must precede any reversal. Routing to stale Blue would strand them.',
    ],
  ],
  recovery: [
    [
      'Damaged copy isolated',
      'How did both spot checks pass?',
      'The samples missed the damaged object. Comparing the restored object with a trusted digest exposed the difference. PGSimCity simulates this check. A real pg_basebackup manifest lists files and can include their checksums.',
      'Check manifest provenance and verification output. PG18 pg_verifybackup can parse the WAL required for a plain backup. Tar verification needs --no-parse-wal. Neither result guarantees recovery to a later target.',
      'Promotion forked timeline 8 from 7. Verify the history file and all required WAL on the path to the target. A successful replay on the old branch would answer a different question.',
    ],
    [
      'Salvage export isolated',
      'What did the preview establish?',
      'A matching-major pg_resetwal dry run previews changes to WAL and control state without applying them. It cannot establish transaction consistency. Only this last-resort exercise proceeds on a disposable stopped copy after normal recovery paths have failed.',
      'Preserve the original. Keep applications away from the salvage copy. After a forced reset, extract immediately and reconstruct on a fresh cluster. A successful startup is weak evidence.',
      'The extra scenario supplies missing WAL. Start again from an intact copy and try ordinary recovery first. The separate reset exercise assumes that route is unavailable.',
    ],
    [
      'Readable rows extracted',
      'Why treat the two tuples differently?',
      'Independent evidence in the lab distinguishes damaged visibility from missing contents. Freezing can make a version visible. Marking its line pointer dead can bypass it for a sequential export. Neither operation recreates a lost payload.',
      'pg_surgery changes heap pages directly. ROLLBACK cannot undo these changes. Even successful surgery can leave indexes or constraints inconsistent. Discard a mistaken clone and restart with an untouched copy.',
      'A ctid locates one physical version. Updates and rewrites can change it. Re-identify the tuple on the exact isolated copy before using any address from the evidence.',
    ],
  ],
  classic: [
    [
      'Checkout blocker traced',
      'What does the blocking PID tell us?',
      'pg_blocking_pids takes the waiting session’s PID. Its result can include both a holder and an incompatible request ahead in the queue. A count of locks cannot establish those relationships.',
      'Match each PID to current activity and the wait graph. Recheck the transaction and its owner before intervening. The model shows a single direct holder.',
      'A zero in the blocker array can represent a prepared transaction. Inspect pg_prepared_xacts and reconcile the global transaction ID with the external coordinator’s decision. There is no live backend to signal for that prepared transaction.',
    ],
    [
      'Cleanup horizon traced',
      'What can keep old rows visible?',
      'A repeatable-read transaction that has taken a snapshot can still need old versions while idle. Vacuum must respect that visibility horizon even if the table is overdue for cleanup.',
      'Compare backend_xmin, transaction state and the cleanup horizon over time. Dead tuple counts alone cannot identify the cause.',
      'A physical slot can retain an xmin reported by standby feedback even while disconnected. Confirm the downstream dependency and restore progress. catalog_xmin alone protects catalog tuples and would not explain retention on this user table.',
    ],
    [
      'Spill budget identified',
      'Why can two nodes spill at once?',
      'The modeled sort and hash each have their own work area. The sort uses work_mem as a base limit. The hash budget uses that setting times hash_mem_multiplier. A single plan can have several operations live at once.',
      'Look for disk-based sorts, multiple hash batches and temporary block I/O on the same representative plan. Workload-wide temp counters cannot attribute every file to one query.',
      'Eight serial sessions times two live hash nodes times 32 MiB times a multiplier of two gives 1,024 MiB in nominal hash budgets. Actual process memory depends on the workload and additional allocations.',
    ],
    [
      'Archive failures traced',
      'Which counters follow the uploads?',
      'pg_stat_archiver reports successful archives and reported failures. A growing queue plus repeated errors points to the archiving path. The checkpointer and WAL sender measure different work.',
      'Compare counter deltas with server logs and destination records. Some failures restart the archiver without updating its failure count. Check continuity across all required WAL files.',
      'An existing WAL name with a different digest must fail the archive attempt. Preserve both files and investigate. Only an identical, durably stored copy can justify acknowledging a repeat.',
    ],
    [
      'Replay backlog located',
      'What arrived but is still waiting?',
      'The standby has flushed more WAL from the stream than it has replayed. Both positions are local. Their difference in this trace measures work already received, in bytes.',
      'Sample pg_last_wal_receive_lsn() and pg_last_wal_replay_lsn() together over time on a streaming standby. To assess delivery, also compare the upstream position on the same timeline.',
      'If the primary has been quiet for 40 minutes, the last replayed transaction may be that old with no byte gap. Compare positions under new writes before attributing the age to delay.',
    ],
  ],
}
