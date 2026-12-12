# Night Shift · PostgreSQL teaching review

Reviewed 12 December 2026 across four missions, 16 incidents, 32 stops, all three difficulties and both street challenges. The review covered prompts, hints, rejected choices, scoring, Hard decisions, dialogue and the 958-line voice script, reports, [first-stop explanations](src/fieldNotes.ts), [case files](src/explainers.ts), [lab panels](src/labResults.ts) and [sources](src/reading.ts).

This was an AI-assisted editorial and engineering review. Independent passes covered PostgreSQL 19, operations, recovery, grading, voice scripts and consistency between the game and experimental evidence. Claude Code Fable reviewed dialogue and explainers. Gemini 4 Neon reviewed the explainers. Disagreements were checked against the released implementation and test results. This is not an endorsement by the PostgreSQL project.

## Browser SQL challenges

The five SQL decisions were added after the editorial review above. [Automated checks](tests/challenge.test.mjs) run the checker against PGlite in WebAssembly. The [browser test](tools/launch.mjs) exercises typing, errors, applying answers and the passenger gate. Select a single PG19 incident with `?pg19&mission=3&sql&sqlplay` for that test. The public shortcut omits `sqlplay`.

- `pg_wait_events` reads the local PG19 catalog. The membership check is specific to this version. It says nothing about whether a particular backend is waiting.
- `spares` contains abbreviated IDs. `worker_queue` holds supplied eligibility flags and scores. `rewrite_windows` uses scenario rates and byte budgets. These tables describe the exercise. They do not sample an external database or predict a production maintenance window.
- In the passenger exercise, the single-column result is either the exact set of admitted IDs with no duplicates or a count. Only the first form checks identity. A query can satisfy a finite collection of examples and still be wrong for another database.
- The [checker](src/judge.ts) executes the submitted query against a fresh session. The [decision handler](src/commitQuery.ts) applies a verified choice to the simulation at the current first stop. SQL never runs against Blue, Green or the player’s machines outside the browser.

## Scary Patch Contest

The separate graveyard review covers [six markers](src/contest.ts) and [12 additional voiced lines](src/whispers.ts). Robert’s [August shortlist](https://www.postgresql.org/message-id/CA%2BTgmob9NY6m0YNFTQ4nFH2d0iC9SQRruDYxfndGKKzh8OC80w%40mail.gmail.com) raised questions for discussion. The game’s quiz, fictional crew and lights are narrative devices. The release outcomes come from the PostgreSQL 19.0 source tree and release documentation.

- September reversions removed [SQL property graphs](https://github.com/postgres/postgres/commit/2b9e1aff4d3), [temporal UPDATE and DELETE](https://github.com/postgres/postgres/commit/a9d2f728240) and [online checksum transitions](https://github.com/postgres/postgres/commit/c05d5ce1236). The [foreign-key batching removal](https://github.com/postgres/postgres/commit/25649d6e791) kept [eligible direct probes](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/adt/ri_triggers.c#L450).
- A disposable local 19.0 cluster with logical WAL completed `REPACK (CONCURRENTLY)` on a keyed table. It accepted `import_stats` and rejected the [earlier name](https://github.com/postgres/postgres/commit/48965e14655) on a postgres_fdw server. The [ANALYZE fallback](https://www.postgresql.org/docs/19/postgres-fdw.html) comes from the manual.
- The same server rejected `CREATE PROPERTY GRAPH`, `DELETE … FOR PORTION OF` and changing `data_checksums` with ALTER SYSTEM. With one intervening NULL, lag returned the preceding non-NULL value only with IGNORE NULLS. On a unique-key conflict, DO SELECT RETURNING returned the existing ticket and DO NOTHING RETURNING returned zero rows.

## Evidence by incident

The tests used local Homebrew PostgreSQL 17.12, 18.7 and 19.0 on Apple Silicon and [pg_repack 1.5.3](https://github.com/reorg/pg_repack/blob/bdf2ce2b53b7faa5963dc0c3d0b6405d98ff1c01/bin/pg_repack.c#L2044). Each script creates new, private, socket-only clusters and removes its own test data. See the [run instructions](README.md#develop).

| Incident | Database observation | What the player is modeling |
| --- | --- | --- |
| PG19 · The crossing | [18 → 19](tools/rehearse.sh) preserved apply after conversion. 10,064 orders arrived. An insert reused an ID until sequence reconciliation. | Clone-capable storage, 50 TiB, rates, I/O reserve and gateway deadline. The lab used copy mode. |
| A silent pager | [Catalog check](tools/rehearse.sh) found the old PG18 event and the three new content modes in PG19. | Wait samples, scanner, hot block trace and layout benchmarks. |
| The empty train | [Eight PG19 plans](tools/rehearse.sh) kept the same 9,999 IDs. A separate unvalidated constraint still produced a hashed subplan. Validation allowed the observed hash anti join. Both versions showed the two DDL lock modes. | Random ban number, station policy and the estimated duration on a large live table. |
| The night crew | [Disabled table](tools/rehearse.sh) scored 4.7, neither flag set. Default parallel cap was zero. | Static scores, worker availability and equal index costs. |
| The last swap | [Native rewrite](tools/rehearse.sh) rejected a parent, a transaction block, FULL and NOTHING. A pre-rewrite snapshot saw zero rows, a fresh one saw 10,000. The final lock timed out behind a reader. | Change rate, 512 bytes per update, disk and stall budgets, the minute-long reader and queue drainage. |
| Rush · Rush hour | [Lock queue](tools/rehearse.sh) confirmed that waiting DDL delayed a later reader. The test released the holder. | Canceling retriable DDL in the game and the three separate LWLock workload traces. |
| The cleanup crew | [Extension trial](tools/rehearse.sh) on PG19 kept a reader alive through 100, 200 and 300 ms lock attempts and replaced a 600,000-row heap. | PG18 vacuum thresholds, worker schedule, log growth and swap window. |
| Rush · The crossing | [17 → 18](tools/verify-rush.sh) copied 1,000 rows, applied an update and insert and left the subscriber sequence unused. New writes on Green were absent on Blue. | Large-copy throughput, conservative WAL budget, FIFO queue and application cutover. |
| False green | [Backup checks](tools/rehearse.sh) verified plain format, rejected parsing WAL inside tar and accepted tar with WAL parsing disabled. | Object damage, replay to a business cutoff and timeline loss. |
| The last checkpoint | [Preview only](tools/rehearse.sh) verified the stopped copy before and after pg_resetwal --dry-run. | No forced reset. The kiosk’s startup and receipt discrepancy are fictional. |
| Ghost passengers | [Clean six-row heap](tools/rehearse.sh) retained a frozen xmin and a dead line pointer across explicit rollbacks. | No damaged production pages. Recovery of the passenger details depends on independent evidence. |
| The lock queue | [Prepared transaction](tools/verify-slots.sh) appeared as zero in the blocker array. The waiting query finished when the lab resolved the transaction. | The regular case uses an idle session with approval to discard the transaction. |
| The old snapshot | [Feedback test](tools/verify-slots.sh) retained one dead tuple until the disposable physical slot was removed. An idle logical slot holding only catalog_xmin remained throughout. | The main case uses an abandoned repeatable-read snapshot. |
| The midnight sort | [Serial sort](tools/verify-slots.sh) spilled under a local 64 kB limit. The session reverted to 8 MB at commit. | Workload and answer of 4 MiB apply only to the in-game trial. |
| The stalled archive | [Local test archive](tools/verify-slots.sh) failed and retried. The original segment matched byte for byte. Failure counters persisted. | Destination outage and capacity. A segment check cannot validate a complete restore. |
| The late replica | [Physical streaming](tools/verify-slots.sh) showed a flushed marker unavailable to queries until replay resumed. | The lab paused replay. The game models slow replay. Both can show a byte gap. |

## Resolving conflicting advice

- The PostgreSQL 19 [parallel worker calculation](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/vacuumparallel.c#L796) applies the autovacuum cap to a single vacuum. Global worker availability is separate. A cap cannot reserve helpers.
- The tested [pg_repack lock loop](https://github.com/reorg/pg_repack/blob/bdf2ce2b53b7faa5963dc0c3d0b6405d98ff1c01/bin/pg_repack.c#L2044) uses a savepoint and short lock timeouts. It can still queue other sessions. Native [PG19 REPACK](https://www.postgresql.org/docs/19/sql-repack.html) has different mechanics.
- An ordinary reader conflicts with [ACCESS EXCLUSIVE](https://www.postgresql.org/docs/18/explicit-locking.html). EXCLUSIVE alone admits ACCESS SHARE. The mode names matter even in a radio line.
- [Temporary file accounting](https://github.com/postgres/postgres/blob/REL_18_7/src/backend/storage/file/fd.c#L2055) can lag the moment a sort begins spilling. Compare completed work and allow time for statistics to arrive.

## Rechecking a change

Run `npm test`, `npm run typecheck` and `npm run build`. Run the relevant isolated database scripts above and `node tools/check-reading.mjs`. The link check verifies accessibility, fragments and source ranges. The reviewer must still check that each passage supports its claim. The browser sequences in [advanced](tools/advanced.mjs), [walk](tools/walk.mjs) and [missions](tools/missions.mjs) exercise completion, clocks, retry, single incidents, saved notes and full mission reports.

Performance, job order, plan costs and recovery outcomes can vary on other versions and workloads. Recheck those assumptions before applying a lesson outside the game.
