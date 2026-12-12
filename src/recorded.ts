import type { Provider } from './consult'

// One archived exchange per incident. Generated with the credited CLIs,
// then reviewed and edited against the incident notes and linked sources.
type Call = { provider: Provider; speaker: number; question: string; answer: string }
export const recorded: Record<string, Call> = {
  'pg19-0': {
    provider: 'Claude Code',
    speaker: 0,
    question:
      'I’ve got 50 TiB and no time for another copy. Why start with a PG18 standby when I need PG19?',
    answer:
      'Converting Green with the matching PG18 pg_createsubscriber reuses its existing data, so you skip another 50 TiB copy. Upgrading Green to PG19 is a separate step after conversion.',
  },
  'pg19-1': {
    provider: 'agy',
    speaker: 2,
    question: 'My old pager went quiet after the upgrade. How do I tell whether I broke the alert?',
    answer:
      'PG18 tracked buffer content waits under LWLock/BufferContent. Compare pg_wait_events across versions. In PG19, look under Buffer for BufferShared, BufferShareExclusive and BufferExclusive. Keep BufferCleanup and mapping waits separate.',
  },
  'pg19-2': {
    provider: 'Codex',
    speaker: 6,
    question: 'Say ticket 42 is good. My ban list contains 99 and a missing ID. Why is 42 stuck outside?',
    answer:
      '42 differs from 99, but comparing 42 with NULL gives unknown. So 42 NOT IN (99, NULL) is unknown too, and WHERE drops the row. Keep the known ban on 99.',
  },
  'pg19-3': {
    provider: 'Claude Code',
    speaker: 1,
    question: 'One vacuum worker left. Should I just dispatch it to the biggest score on this screen?',
    answer:
      'First check do_vacuum and do_analyze in pg_stat_autovacuum_scores. Skip tables where both flags are false. You’re ranking eligible tables in a snapshot, which cannot guarantee what autovacuum will schedule next.',
  },
  'pg19-4': {
    provider: 'agy',
    speaker: 7,
    question: 'Why did the ticket line stop when the rewrite was marked concurrent?',
    answer:
      'PG19 native REPACK (CONCURRENTLY) still uses an ACCESS EXCLUSIVE swap. A long ACCESS SHARE holder blocks that swap, and the queued exclusive request can block later readers in the ticket line.',
  },
  'rush-0': {
    provider: 'Codex',
    speaker: 5,
    question: 'Two readers can share a table. How could one end up waiting behind a reader?',
    answer:
      'Here a table change needs ACCESS EXCLUSIVE and queues behind the first reader. A later reader can get stuck behind that waiting change, even though both readers could share the table.',
  },
  'rush-1': {
    provider: 'Claude Code',
    speaker: 1,
    question:
      'My estimate says vacuum becomes eligible in ninety seconds. Can I tell dispatch it starts then?',
    answer:
      'Give dispatch an estimate. Even if the model predicts eligibility in ninety seconds, worker availability and launcher scheduling can delay the actual start.',
  },
  'rush-2': {
    provider: 'Codex',
    speaker: 4,
    question:
      'Suppose we apply changes at 240 MiB/s and take in 180 MiB/s. Why isn’t the backlog falling at 240?',
    answer:
      'Every second, you apply 240 MiB of changes while another 180 MiB arrives. At those steady rates, the backlog shrinks by 60 MiB/s.',
  },
  'recovery-0': {
    provider: 'agy',
    speaker: 3,
    question: 'All backup digests match. Can I tell Mara we’ve recovered her ticket office?',
    answer:
      'Not yet, because matching backup digests against the manifest does not prove recovery works. You still need an isolated restore to replay the required WAL to the target and pass business checks.',
  },
  'recovery-1': {
    provider: 'Claude Code',
    speaker: 3,
    question: 'The salvage copy started after a WAL reset. Why are you still holding the ferry?',
    answer:
      'pg_resetwal is a last resort, and starting up afterward does not prove consistency. Keep the salvage copy isolated, never serve it, and reconcile its export against signed receipts.',
  },
  'recovery-2': {
    provider: 'Codex',
    speaker: 7,
    question: 'If the heap lost a booking, what will rebuilding the index buy me?',
    answer:
      'Rebuilding the index can’t bring back a booking lost from the heap, where the table stores its rows. On a fresh copy, compare the bookings with the independent manifest and reconcile any differences.',
  },
  'classic-0': {
    provider: 'agy',
    speaker: 5,
    question: 'The blocker is idle in transaction. What would cancelling the query actually cancel?',
    answer:
      'Nothing, because an idle in transaction session has no active statement running, yet it may keep holding locks until the transaction ends. Verify the session owner and get approval before taking action.',
  },
  'classic-1': {
    provider: 'Claude Code',
    speaker: 1,
    question: 'I’ve run cleanup and dead tuples keep piling up. What could an old snapshot be protecting?',
    answer:
      'An old snapshot may still be able to see older row versions, so cleanup cannot remove them yet. Compare the cleanup horizon across several samples to see whether it stays stuck.',
  },
  'classic-2': {
    provider: 'Codex',
    speaker: 2,
    question: 'Why does a single report need more memory than the work_mem on its connection?',
    answer:
      'Each sort or hash operation gets its own work_mem base allowance, and several can run at once. hash_mem_multiplier can raise the allowance for hashes, though each operation may use less than its limit.',
  },
  'classic-3': {
    provider: 'agy',
    speaker: 3,
    question: 'The standby is caught up. What proof do we have that the archive is healthy?',
    answer:
      'None from the standby alone. Streaming and WAL archiving are separate. Check pg_stat_archiver for the last failure and success, then check the archive backlog separately. One successful file cannot prove restore readiness.',
  },
  'classic-4': {
    provider: 'Claude Code',
    speaker: 4,
    question: 'B keeps flushing new WAL, but replay falls further behind. What should I measure next?',
    answer:
      'Track the gap between locally flushed and replayed WAL over time, and check whether replay is paused. That tells you about local replay only, and judging transfer from the primary needs the source position.',
  },
}
