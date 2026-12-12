import type { Campaign } from './dialogue'

// Small, reproducible database results. The much larger traffic scenarios
// are intentionally separate from these observations in tools/rehearse.sh.
const pg19 = [
  [
    'A duplicate even after catch-up',
    'PG18 · pg_createsubscriber --dry-run\nStandby preserved · postmaster stopped\nConvert on 18 · pg_upgrade on Green\nPG18 publisher → PG19 subscriber\n10,000 initial rows + 64 new orders\nSubscriber count      10,064\nFirst local insert    duplicate key\nAfter sequence sync   next ID 10,074',
    'IDs started at 10. The rows arrived with their IDs. The local sequence still pointed into that range. This small test used the default pg_upgrade copy mode.',
  ],
  [
    'Where the old alarm went',
    'PG18  LWLock  BufferContent\nPG19  Buffer  BufferShared\n      Buffer  BufferShareExclusive\n      Buffer  BufferExclusive\n\nSeparate waits\n      Buffer  BufferCleanup\n      LWLock  BufferMapping',
    'These are catalog entries. Only the instrumented replay identified a hot block.',
  ],
  [
    'Why the train was empty',
    'Blocked IDs          32, NULL\nNOT IN               0 admitted\nOnly NULL            0 admitted\nExclude NULL         9,999 admitted\n\nAfter cleanup and NOT NULL on both keys\nPG18  hashed SubPlan\nPG19  Hash Anti Join\n\nStaged NOT NULL on 18 and 19\nADD … NOT VALID    AccessExclusiveLock\nNew NULL rejected · existing row retained\nAfter cleanup and a separate commit\nVALIDATE    ShareUpdateExclusiveLock',
    'WHERE keeps true comparisons. A NULL makes the unmatched NOT IN result unknown. In a separate run, the unvalidated NOT NULL still gave a hashed subplan. After validation the same PG19 query gave a hash anti join. Plans depend on costs.',
  ],
  [
    'A high score with no work',
    'pg_stat_autovacuum_scores · audit\n470 inserts / analyze threshold 100\nscore            4.7\ndo_vacuum        false\ndo_analyze       false',
    'Routine autovacuum was disabled on this table. No wraparound work was due. A score alone cannot tell you if a worker will act.',
  ],
  [
    'An empty report after a successful swap',
    'REPACK (CONCURRENTLY) sales_dec\nBefore rewrite          10,000 rows\nOld snapshot, first read     0 rows\nFresh snapshot          10,000 rows\n\nSeparate native test · orders\nFinal lock timed out at 1.8 s\nSeparate pg_repack test · 600,000 rows\nSwap retries · 100 → 200 → 300 ms limits\nReader completed · heap replaced\nFinal count · 600,000 rows',
    'The old snapshot missed the replacement rows. The fresh snapshot confirmed they survived. The separate extension trial uses the optional pg_repack build.',
  ],
] as const

type Observation = readonly [title: string, trace: string, scope: string]
const evidence: Record<Campaign, readonly Observation[]> = {
  pg19,
  rush: [
    [
      'A waiter blocked a reader',
      'Session A       ACCESS SHARE granted\nSession B       ALTER TABLE queued\nSession C       SELECT waits behind B\nAfter A ended   DDL and SELECT finished',
      'pg_blocking_pids identified B in front of C. The database test released the original holder. In the incident we had permission to cancel the waiting migration instead. The LWLock workload samples are simulated.',
    ],
    [
      'The copy survived the lock retries',
      'pg_repack 1.5.3 · 600,000 rows\nReader entered during the copy\nlock_timeout settings  100 → 200 → 300 ms\nReader returned its row\nHeap replaced · final count 600,000',
      'This separate extension test ran on PG19 with --no-kill-backend. The client trace shows limits on successive attempts. The reader was released once the 300 ms limit was set. The PG18 threshold exercise and its worker timings use modeled inputs.',
    ],
    [
      'What came across to Green?',
      'PG17 publisher → PG18 subscriber\nInitial copy          1,000 rows\nLater update + insert 1,001 rows\nSubscriber sequence   never called\nAfter transfer        next ID 1,002',
      'The two ordered tables matched at the final marker. The new sale on Green was absent on Blue. We tested one table and one writer. Copy speeds, gateway delays and the 50 TiB load are simulated.',
    ],
  ],
  recovery: [
    [
      'Two backup formats, different checks',
      'Plain pg_basebackup       passed\nTar with WAL parsing      rejected\nTar with --no-parse-wal   passed',
      'The error was a format restriction. A successful file check cannot certify later recovery through a target time. The damaged object in the game is simulated.',
    ],
    [
      'What a dry run leaves behind',
      'Stopped copy · pg_resetwal --dry-run\nNext transaction ID       previewed\nFirst new WAL segment     previewed\nBackup verified again     passed',
      'The test only previewed changes on a disposable copy. No WAL reset was performed. The partial transaction and four receipts are a teaching scenario.',
    ],
    [
      'The rollback did not restore the page',
      'Fresh heap · IDs 1 through 6\nFreeze ID 2 · ROLLBACK\nKill ID 3 · ROLLBACK\nID 2 xmin      2 (frozen)\nHeap scan      1, 2, 4, 5, 6',
      'The test exercised both functions on known tuples in an isolated clean heap. It demonstrates irreversible changes. It does not establish that damaged data is recoverable.',
    ],
  ],
  classic: [
    [
      'A blocker without a running backend',
      'Prepared transaction    ACCESS EXCLUSIVE\nQueued SELECT           waiting\npg_blocking_pids        included 0\nLab rollback            reader returned 12',
      'This separate drill used a prepared transaction with a known outcome. The incident’s idle holder had a normal backend PID. Never infer the global outcome of a prepared transaction from its locks.',
    ],
    [
      'Two inactive slots, one cleanup horizon',
      'Physical slot      retained feedback xmin\nLogical slot       catalog_xmin only\nFirst VACUUM       1 dead row retained\nSecond VACUUM      1 row removed',
      'The standby disconnected after supplying feedback. The disposable physical slot alone was removed between tests. The logical control slot remained. In production, dropping a required slot can force a new copy.',
    ],
    [
      'A transaction-local sort spill',
      'Serial sort · 50,000 rows\nSession work_mem     8 MB\nSET LOCAL            64 kB\nSort method          external merge\nAfter COMMIT         8 MB',
      'Temporary bytes increased after the sort. This checks the spill and setting scope. The 4 MiB answer belongs to the game’s fixed workload and tested choices.',
    ],
    [
      'Did the original segment make it?',
      'Archive command rejected the copy\nCompleted WAL still pending\nRetry succeeded · archived bytes matched\nEarlier failures remained counted',
      'The disposable archive deliberately returned failure before accepting the retry. The test compared the segment byte for byte. This alone cannot prove the whole recovery chain.',
    ],
    [
      'Flushed but still invisible',
      'Replay paused on test standby\nReceive LSN reached marker · rows seen 0\nReplay resumed             · rows seen 1',
      'The test deliberately held replay to separate it from delivery. In the game replay is running slowly. The two-position check works for both causes, so inspect pause state separately.',
    ],
  ],
}

const repo = 'https://github.com/NikolayS/PGSimCity-NightShift/blob/main/'
export function labScript(route: Campaign, index: number) {
  if (route === 'classic') return 'verify-slots.sh'
  if (route === 'rush' && index === 2) return 'verify-rush.sh'
  return 'rehearse.sh'
}

export function labResult(route: Campaign, index: number, incident?: string) {
  const [title, trace, reason] = evidence[route][index]
  const versions =
    route === 'pg19'
      ? index < 3
        ? '18.7 and 19.0'
        : '19.0'
      : route === 'rush'
        ? ['18.7', '19.0', '17.12 and 18.7'][index]
        : '18.7'
  const script = labScript(route, index)
  const label = incident ? incident : 'PostgreSQL lab · View results'
  return `<details class="fieldNotes labResult"${incident ? ' name="labRecord"' : ''}><summary><span>${label}</span><b>PG ${versions}</b></summary>
    <strong>${title}</strong><pre>${trace}</pre><p>${reason}</p>
    <small>Disposable test clusters · PostgreSQL ${versions}</small>
    <nav class="labLinks" aria-label="Reproduce this test">
    <a href="${repo}tools/${script}" target="_blank" rel="noopener noreferrer">Test script ↗</a>
    <a href="${repo}POSTGRES-REVIEW.md#evidence-by-incident" target="_blank" rel="noopener noreferrer">Scope &amp; limits ↗</a>
    </nav></details>`
}
