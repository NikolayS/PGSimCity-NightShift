import type { Campaign } from './dialogue'
type Link = [string, string, string]
const docs = (version: number, path: string, title: string): Link => [
  'PG ' + version,
  title,
  'https://www.postgresql.org/docs/' +
    version +
    '/' +
    path.replace('#', '.html#') +
    (path.includes('#') ? '' : '.html'),
]
const code = (v: 18 | 19, path: string, title: string): Link => [
  'Source',
  title,
  'https://github.com/postgres/postgres/blob/REL_' +
    (v === 18 ? '18_7' : '19_0') +
    '/' +
    (path.startsWith('contrib/') ? '' : 'src/') +
    path,
]
const episode = (slug: string, title: string): Link => [
  'PostgresFM',
  title,
  'https://postgres.fm/episodes/' + slug,
]
const post = (url: string, title: string): Link => ['Article', title, 'https://' + url]
const waits = docs(19, 'monitoring-stats#WAIT-EVENT-BUFFER-TABLE', 'Wait event tables')
const pgRepack: Link = [
  'Source',
  'pg_repack · lock retry loop',
  'https://github.com/reorg/pg_repack/blob/bdf2ce2b53b7faa5963dc0c3d0b6405d98ff1c01/bin/pg_repack.c#L2044',
]
const repl = docs(18, 'logical-replication-restrictions', 'What logical replication leaves out')
const pglocks = docs(18, 'explicit-locking', 'Conflicting lock modes')
const blocking = docs(18, 'functions-info#FUNCTIONS-INFO-SESSION', 'pg_blocking_pids')
const locks = episode('locks', 'Locks')
const lockPost = post(
  'www.citusdata.com/blog/2018/02/15/when-postgresql-blocks/',
  'Citus · Queues behind schema changes',
)
const damage = episode('corruption', 'Corruption')
const vacuum = docs(18, 'routine-vacuuming', 'Routine vacuuming')
const pitr = docs(18, 'continuous-archiving', 'Continuous archiving and PITR')
export const reading: Record<Campaign, Link[][]> = {
  pg19: [
    [
      docs(18, 'app-pgcreatesubscriber', 'pg_createsubscriber · Convert a physical standby'),
      repl,
      docs(18, 'sql-createtable', 'Unlogged tables on standbys'),
      docs(19, 'sql-altersubscription', 'REFRESH SEQUENCES'),
      docs(19, 'logical-replication-upgrade', 'Upgrade a subscriber'),
      docs(19, 'pgupgrade', 'pg_upgrade checks and clone mode'),
      docs(19, 'logical-replication-restrictions', 'Sequence limitations'),
      post(
        'www.percona.com/blog/easy-guide-to-switching-postgresql-physical-replication-to-logical-replication-with-pg_createsubscriber/',
        'Percona · Physical to logical replication',
      ),
      episode('pg_upgrade-tricky-and-dangerous-parts', 'The tricky parts of pg_upgrade'),
      episode('logical-replication-common-issues', 'Logical replication pitfalls'),
      code(18, 'bin/pg_basebackup/pg_createsubscriber.c#L1015', 'pg_createsubscriber.c'),
      code(19, 'bin/pg_upgrade/check.c#L2561', 'pg_upgrade checks'),
      code(19, 'backend/commands/subscriptioncmds.c#L1341', 'Sequence refresh'),
    ],
    [
      waits,
      docs(19, 'release-19', 'PG19 changes to monitoring'),
      post(
        'www.dbexplore.com/postgresql/19/buffer-wait-event-renames/',
        'DBExplore · Buffer event changes',
      ),
      episode('wait-events', 'Wait events'),
      episode('lwlocks', 'LWLocks'),
      code(19, 'backend/utils/activity/wait_event_names.txt#L294', 'Wait event definitions'),
      code(19, 'backend/storage/buffer/bufmgr.c#L5996', 'Buffer manager'),
    ],
    [
      docs(19, 'functions-subquery#FUNCTIONS-SUBQUERY-NOTIN', 'NOT IN and NULL'),
      docs(19, 'release-19', 'Planner changes'),
      docs(18, 'release-18', 'Named NOT NULL and NOT VALID'),
      docs(19, 'sql-altertable', 'ADD and VALIDATE CONSTRAINT'),
      code(19, 'backend/commands/tablecmds.c#L4753', 'ALTER TABLE lock selection'),
      post('postgrespro.com/blog/pgsql/5973412', 'Postgres Pro · PG19 planner changes'),
      episode('nulls-the-good-the-bad-the-ugly-and-the-unknown', 'NULLs and the unknown'),
      code(19, 'backend/optimizer/plan/subselect.c#L1376', 'Planner · subselect.c'),
    ],
    [
      docs(19, 'monitoring-stats#MONITORING-PG-STAT-AUTOVACUUM-SCORES-VIEW', 'pg_stat_autovacuum_scores'),
      docs(19, 'runtime-config-vacuum', 'Vacuum worker limits'),
      post('clickhouse.com/blog/postgres-19-new-system-views', 'ClickHouse · New system views'),
      episode('postgres-19', 'Postgres 19 · Autovacuum priorities'),
      episode('autovacuum', 'Autovacuum'),
      code(19, 'backend/postmaster/autovacuum.c#L3675', 'Score view'),
      code(19, 'backend/postmaster/autovacuum.c#L1933', 'Scheduling'),
      code(19, 'backend/commands/vacuumparallel.c#L796', 'Parallel index work'),
    ],
    [
      docs(19, 'sql-repack', 'REPACK (CONCURRENTLY) and the final swap'),
      [
        'pgsql-hackers',
        'Nikolay’s proposed warning · queueing and no retry',
        'https://www.postgresql.org/message-id/CAM527d_Uc0yRTBHQWCz5vGg%2BpOeGxW7Bt5hkcirLmSCntCD6Qg%40mail.gmail.com',
      ],
      docs(19, 'progress-reporting', 'Rewrite progress'),
      docs(19, 'runtime-config-client#GUC-LOCK-TIMEOUT', 'What lock_timeout limits'),
      docs(19, 'mvcc-caveats', 'Snapshots and rewrites'),
      post('postgres.ai/blog/20261207-pg19-repack-concurrently', 'PostgresAI · REPACK benchmarks'),
      post('www.enterprisedb.com/blog/squeezing-tables-postgres-19', 'EDB · Squeezing tables'),
      episode('postgres-19-repack-concurrently-rip-pg_repack', 'REPACK (CONCURRENTLY) · RIP pg_repack?'),
      code(19, 'backend/commands/repack.c#L3476', 'Native final swap lock'),
      ['Extension', 'pg_repack · timeouts and no-kill policy', 'https://reorg.github.io/pg_repack/'],
      pgRepack,
      code(19, 'backend/commands/repack_worker.c#L225', 'Change capture worker'),
    ],
  ],
  rush: [
    [
      pglocks,
      blocking,
      docs(18, 'ddl-partitioning#DDL-PARTITION-PRUNING', 'Plan-time and execution-time pruning'),
      docs(18, 'subxacts', 'Subtransactions and cache overflow'),
      docs(18, 'monitoring-stats#WAIT-EVENT-TABLE', 'PG18 wait events'),
      post(
        'ardentperf.com/2024/03/03/postgres-indexes-partitioning-and-lwlocklockmanager-scalability/',
        'Ardent Performance · LockManager contention',
      ),
      post(
        'postgres.ai/blog/20210831-postgresql-subtransactions-considered-harmful',
        'PostgresAI · Subtransactions',
      ),
      locks,
      episode('lwlocks', 'LWLocks'),
      code(18, 'backend/storage/lmgr/proc.c#L1176', 'Lock wait queues'),
      code(18, 'backend/storage/lmgr/lwlock.c#L1180', 'Lightweight locks'),
    ],
    [
      vacuum,
      docs(18, 'runtime-config-vacuum', 'Thresholds and caps'),
      ['Extension', 'pg_repack manual', 'https://reorg.github.io/pg_repack/'],
      post('www.enterprisedb.com/blog/autovacuum-tuning-basics', 'EDB · Tuning autovacuum'),
      episode('autovacuum', 'Autovacuum'),
      episode('bloat', 'Bloat'),
      code(18, 'backend/postmaster/autovacuum.c#L2967', 'Worker scheduling'),
      pgRepack,
    ],
    [
      docs(17, 'logical-replication-publication', 'Publisher and replica identity'),
      docs(17, 'logical-replication-restrictions', 'Schema and sequence limits on the 17 publisher'),
      docs(18, 'logical-replication-subscription', 'Initial copy and subscriptions'),
      repl,
      post(
        'tapoueh.org/blog/2026/10/zero-downtime-postgres-upgrades-with-logical-replication/',
        'Dimitri Fontaine · Logical upgrades',
      ),
      episode('logical-replication', 'Logical replication'),
      episode('upgrades', 'Upgrades'),
      docs(18, 'logical-replication-architecture', 'How table synchronization works'),
      code(18, 'backend/replication/logical/tablesync.c#L12', 'Parallel table synchronization'),
      code(18, 'backend/replication/logical/tablesync.c#L1319', 'Initial table copy'),
      code(18, 'backend/replication/logical/worker.c#L2405', 'Apply worker'),
    ],
  ],
  recovery: [
    [
      docs(18, 'app-pgverifybackup', 'pg_verifybackup checks'),
      docs(18, 'app-pgbasebackup', 'Backup formats and manifests'),
      docs(18, 'continuous-archiving#BACKUP-TIMELINES', 'Recovery timelines'),
      pitr,
      post(
        'www.dbi-services.com/blog/postgresql-18-verify-tar-format-and-compressed-backups/',
        'dbi services · Verifying compressed backups',
      ),
      episode('backups', 'Backups'),
      episode('pgbackrest', 'pgBackRest'),
      code(18, 'bin/pg_verifybackup/pg_verifybackup.c#L363', 'Backup verification'),
    ],
    [
      docs(18, 'app-pgresetwal', 'pg_resetwal warnings'),
      pitr,
      post(
        'rhaas.blogspot.com/2020/05/dont-manually-modify-postgresql-data.html',
        'Robert Haas · Data directory dangers',
      ),
      damage,
      code(18, 'bin/pg_resetwal/pg_resetwal.c#L894', 'pg_resetwal.c'),
    ],
    [
      docs(18, 'pgsurgery', 'pg_surgery warnings'),
      docs(18, 'ddl-system-columns', 'ctid and row versions'),
      docs(18, 'amcheck', 'What amcheck can verify'),
      post(
        'rhaas.blogspot.com/2012/03/why-is-my-database-corrupted.html',
        'Robert Haas · Causes of corruption',
      ),
      damage,
      code(18, 'contrib/pg_surgery/heap_surgery.c#L260', 'Heap surgery'),
    ],
  ],
  classic: [
    [
      blocking,
      pglocks,
      docs(18, 'functions-admin#FUNCTIONS-ADMIN-SIGNAL', 'Cancel or terminate'),
      docs(18, 'view-pg-prepared-xacts', 'Prepared transactions'),
      docs(18, 'sql-rollback', 'ROLLBACK'),
      lockPost,
      locks,
      code(18, 'backend/utils/adt/lockfuncs.c#L466', 'Blocker lookup'),
    ],
    [
      vacuum,
      docs(18, 'view-pg-replication-slots', 'Slot xmin and catalog_xmin'),
      docs(18, 'warm-standby#STREAMING-REPLICATION-SLOTS', 'Feedback and replication slots'),
      code(18, 'backend/replication/walsender.c#L2563', 'Standby feedback'),
      docs(18, 'functions-admin#FUNCTIONS-ADMIN-SIGNAL', 'Terminate an abandoned backend'),
      docs(18, 'transaction-iso', 'Repeatable read'),
      post(
        'www.enterprisedb.com/blog/when-autovacuum-does-not-vacuum',
        'EDB · When autovacuum cannot clean',
      ),
      episode('vacuum', 'Vacuum'),
      episode('mvcc', 'MVCC'),
      code(18, 'backend/storage/ipc/procarray.c#L1735', 'Visibility horizons'),
    ],
    [
      docs(18, 'runtime-config-resource#GUC-WORK-MEM', 'work_mem and hash memory'),
      docs(18, 'monitoring-stats', 'When cumulative statistics update'),
      code(18, 'backend/storage/file/fd.c#L2055', 'Temporary file accounting'),
      docs(18, 'sql-set', 'SET LOCAL'),
      post(
        'aws.amazon.com/blogs/database/tune-sorting-operations-in-postgresql-with-work_mem/',
        'AWS · Tuning sorts',
      ),
      episode('estimating-work_mem', 'Estimating work_mem'),
      code(18, 'backend/executor/nodeHash.c#L3622', 'Hash memory limit'),
      code(18, 'backend/utils/sort/tuplesort.c#L1169', 'Sort implementation'),
    ],
    [
      docs(18, 'monitoring-stats#MONITORING-PG-STAT-ARCHIVER-VIEW', 'pg_stat_archiver'),
      pitr,
      post(
        'www.crunchydata.com/blog/postgres-is-out-of-disk-and-how-to-recover-the-dos-and-donts',
        'Crunchy Data · Disk exhaustion',
      ),
      episode('pgbackrest', 'pgBackRest'),
      episode('wal-and-checkpoint-tuning', 'WAL and checkpoint tuning'),
      code(18, 'backend/postmaster/pgarch.c#L381', 'Archiver process'),
    ],
    [
      docs(18, 'functions-admin#FUNCTIONS-RECOVERY-INFO-TABLE', 'Standby positions'),
      docs(18, 'monitoring-stats#MONITORING-PG-STAT-REPLICATION-VIEW', 'pg_stat_replication'),
      post('www.dbexplore.com/blog/replication-lag-is-three-numbers/', 'DBExplore · Three measures of lag'),
      episode('replication', 'Replication'),
      code(18, 'backend/access/transam/xlogfuncs.c#L338', 'WAL position functions'),
    ],
  ],
}
