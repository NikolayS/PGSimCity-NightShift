# PGSimCity • Night Shift

[Play in your browser](https://nikolays.github.io/PGSimCity-NightShift/) · [Listen to Night Express (MP3, 60 s)](https://nikolays.github.io/PGSimCity-NightShift/night-express.mp3) · [Watch the gameplay trailer (MP4, 54 s)](https://nikolays.github.io/PGSimCity-NightShift/night-shift.mp4?v=workload)

[![PGSimCity’s elephant-shaped island from the air at night](public/trailer.jpg)](https://nikolays.github.io/PGSimCity-NightShift/night-shift.mp4?v=workload)

The first train leaves at sunrise. Upgrade a 50 TiB PostgreSQL 18 cluster to 19 using a spare physical replica while stations across the city sell tickets. The default mission takes you through five incidents and ten stops. Each mission and difficulty has its own checkpoint.

**First time here?** [Preview the help desk](public/first-request.png) or [open PG19 Study](https://nikolays.github.io/PGSimCity-NightShift/?pg19), read **Request 01**, and choose **Navigate** for controls or **Hint** for a clue. Select **Start solving**, then **Walk to Backend Row**. When the gold button changes to **Inspect spares**, compare the three servers with Blue. Inspecting them is safe. You can reopen **Request** on the street or at the console without losing your selections.

[Open the PostgreSQL lab](https://nikolays.github.io/PGSimCity-NightShift/?lab) to see results and test scripts for every incident, without starting a shift. The tests used small, disposable PostgreSQL clusters. The database size, workload and time limits are part of the simulation.

[**Try the passenger gate in SQL**](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=3&sql). Ten thousand tickets sold. The station is empty. Open the SQL challenge, choose **Starter**, then **Run**. Inspect `TABLE blocked;`. Fix the filter, choose **Test SQL**, then **Open passenger gate** to dispatch the Night Express.

**PG19 Study** opens by default. The four missions contain 16 requests in total. Each request takes you through one database incident. Any incident can be played on Easy, Medium or Hard. Select [Choose mission](https://nikolays.github.io/PGSimCity-NightShift/?missions) while the city loads, open any of the four mission rows on the title screen or press **P → Choose mission** on the street. Pick a mission to start or resume it, or select any of the 16 individual incidents for a separate score out of 200. Playing a single incident keeps your mission checkpoint. Switching mid-incident discards unfinished work after you confirm.

| Mission | What you’ll do |
| --- | --- |
| [PostgreSQL 19](https://nikolays.github.io/PGSimCity-NightShift/?pg19) | Upgrade the subscriber, rebuild a broken alert, debug a passenger query, schedule autovacuum, and survive the last lock of native REPACK (CONCURRENTLY). |
| [Original Shift](https://nikolays.github.io/PGSimCity-NightShift/?classic) | Solve five incidents using PGSimCity’s model. Existing checkpoints still work. |
| [Rush Hour](https://nikolays.github.io/PGSimCity-NightShift/?rush) | Work through five contention waves, tune autovacuum, run the pg_repack extension and budget an earlier 17 → 18 migration using an initial copy. |
| [Recovery Lab](https://nikolays.github.io/PGSimCity-NightShift/?recovery) | Verify a backup that passed a misleading spot check, salvage an unstartable cluster, and reconstruct a passenger manifest. |

Night Shift builds on [PGSimCity v0.59.2](https://github.com/NikolayS/PGSimCity/tree/27195803d3978148d32bad4763f93eb710400d4e). The browser loads the original island outline, district and building factories, access bridges, underground storage, collision engine, and simulation. Night Shift adds rain, reflective paving, trains, street furniture, infill towers, shopfronts and mission consoles. The PostgreSQL simulation runs in the browser. The optional AI desk can also consult a coding agent you choose.

[The earlier street-grid edition](https://nikolays.github.io/PGSimCity-NightShift/street/) remains playable separately. Its [source](https://github.com/NikolayS/PGSimCity-NightShift/tree/ab1d9e9) and save slot are independent.

## Scary Patch Contest

[Enter the Patch Graveyard](https://nikolays.github.io/PGSimCity-NightShift/?graveyard) or press **H** during any mission. You can also choose the graveyard on the expanded map. Hold **R** to walk to the arch, then use **E** to open the register. On a touchscreen, hold Follow and tap the prompt. You can visit the markers in any order. Press **H** again to resume your mission route.

The six markers follow the [August 2026 discussion on pgsql-hackers](https://www.postgresql.org/message-id/CA%2BTgmob9NY6m0YNFTQ4nFH2d0iC9SQRruDYxfndGKKzh8OC80w%40mail.gmail.com). Each decision reveals what happened by PostgreSQL 19.0, with links to the release documentation or the relevant code. Look for **✦** in conversations with the crew. Each secret adds a light above the arch. Your browser remembers the lights separately from mission progress. The detour has no deadline or score penalty.

## Night Express

The first visit in a tab opens with a [54-second flight into the city](https://nikolays.github.io/PGSimCity-NightShift/?trailer). The game loads underneath. **Skip to game** or **Esc** takes you to the title, or to the loading screen if the city is still building. **Choose mission** lets you queue a shift immediately. The title screen has the full 1080p replay. To go directly to the title, [skip the trailer](https://nikolays.github.io/PGSimCity-NightShift/?play). Direct mission and destination links also skip it, as do reduced motion and browser-reported data saver mode.

Sound starts enabled. If your browser blocks autoplay with sound, the speaker turns amber. Tap the picture, press **M** or click **Sound on click** or **Sound on tap** to hear the trailer. The first ordinary interaction also unlocks the loading and title music. While sound is playing, the speaker or **M** mutes the whole game. Your mute carries into the shift until you turn sound back on. The piano, strings and station bell theme ends when the crew makes its first dispatch.

## The browser workstation

Press **~** or the backtick key on the street or at a station to [open the workstation](public/workstation.png). The tmux-style bar also opens from the station panel. Use **Ctrl+B** then **N**, or choose a window directly. **Esc** goes back. The Hard timer keeps running at the desk.

| Window | What runs | Try it |
| --- | --- | --- |
| **0:psql** | [PGlite](https://pglite.dev/) runs a real, disposable PostgreSQL 19 database in WebAssembly. The game implements a subset of psql commands against its catalogs. | `\d`, `\d orders`, `SELECT version();`, `EXPLAIN SELECT * FROM orders WHERE id = 55;` |
| **1:sh** | [Bashkit](https://github.com/everruns/bashkit) runs a shell in WebAssembly with a virtual filesystem. PostgreSQL utilities, service state, and Patroni are simulated. | `ls`, `cat README`, `cat "$PGDATA/PG_VERSION"`, `systemctl status postgresql`, `echo $?` |
| **2:case** | The current mission’s simulated readings, including properties of Blue and Green that differ from the local SQL sample. | At Backend Row choose **wal level** and **System ID**. IDs are shortened for the game. Compare full identifiers on real servers. |

Each engine loads on demand. The console shows how many MiB have arrived after decompression. A transfer that stalls for 18 seconds retries once. **Reset** restarts that window. The SQL checker can reuse cached files. Type `help` for shortcuts. Up and Down recall commands. Use `\x` for vertical results. The display previews up to 80 rows and 36 columns. **Reset** discards changes in that window. **Ctrl+C** while busy resets a stalled session. Commands run locally in workers. Neither window connects to your machine’s files or an external cluster.

- After matching a spare and freezing schema changes, choose **Dry run** in Green’s shell. This records the same free rehearsal as the desk button. The conversion still requires your decision.
- In [The empty train](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=3), run **Original** and compare the two passenger filters in PostgreSQL. If your count matches the incident, the selection carries back to the desk. The sample resets at the next stop.
- During offline recovery the shell opens first. The local practice database remains separate from the unavailable mission server.

### Solve a request with your own query

Each PG19 incident offers a SQL decision at its first stop. Choose **0:psql**. **Enter** runs SQL, **Shift+Enter** inserts a line break and **Ctrl+Enter** tests your answer. The checker uses your current text or your last query. A failed check costs no points or attempts. The Hard clock runs at a desk. You can also test from the street with **~** and bring your result to the desk. The ordinary buttons remain available.

| Direct challenge | What to return | Effect |
| --- | --- | --- |
| [The crossing](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=1&sql) | The matching physical standby’s slot from `spares` | Stage the spare for inspection. You still control the conversion. |
| [A silent pager](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=2&sql) | Three content wait names from `pg_wait_events` | Wire the pager and unlock the next stop. |
| [The empty train](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=3&sql) | Admitted order IDs or their count | Open the gates and send the train on its way. |
| [The night crew](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=4&sql) | Two eligible names in order from `worker_queue` | Dispatch the simulated worker. |
| [The last swap](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=5&sql) | One rate from `rewrite_windows` within both budgets | Stage that rate for the rewrite simulation. |

**Test SQL** runs one read-only query against fresh data in a separate PostgreSQL 19 worker. It compares results, so different SQL formulations can pass. The train checks five passenger lists including duplicate bans, unknown IDs and every ticket blocked. Returning IDs tests membership, while returning a count tests only the total. The fixtures cannot prove arbitrary queries correct. The pager reads the local PostgreSQL catalog. Other challenge tables contain scenario data. Your scratch tables, edits and transaction state stay in your working session.

[![The Night Express leaving the elevated platform above Backend Row](public/departure.png)](https://nikolays.github.io/PGSimCity-NightShift/?pg19&mission=3&sql)

At each first-stop report, open **Radio** to ask three crew members about the next task. On the upgrade’s second stop, try different apply rates and check the projected backlog over 60 seconds in **City traffic**.

To check the SQL on local throwaway PostgreSQL 17, 18 and 19 instances, run `bash tools/check-console.sh`. The script checks the replay-pause function with EXPLAIN on a primary. A live result requires a standby.

## AI desk

Press **I** on the street or at a console. Press **T** near a crew member and choose **AI desk** to let the current speaker ask a question. The Hard clock pauses while the desk is open. Reading, asking and challenging cost no points or attempts.

* **Crew call** opens one archived exchange per incident. The eight crew members asked [Claude Code](https://code.claude.com/docs/en/cli-reference), [Codex](https://developers.openai.com/codex/noninteractive/) and [agy](https://antigravity.google/docs/cli/headless/) about their cases. The [16 replies](src/recorded.ts) were generated in three batches from public scenarios, then reviewed and edited against the [PostgreSQL evidence](POSTGRES-REVIEW.md). Open **Check the sources** for the references.
* **Check a draft** puts a different proposal in front of you at each of the 32 stops. Back it or challenge it, then compare your reasoning with the crew’s. Some drafts contain deliberate mistakes.
* **Ask an agent** lets you write your own question or use a crew member’s. **Inspect brief** shows the exact question, case and current readings. On the street you get the dispatch without console readings. Agent replies appear as unverified text alongside a reviewed clue. Keep the same question and ask a second agent to compare replies. You still make every console decision.

The public game works without an AI account. Select **Device** to use a compatible [browser model](https://developer.chrome.com/docs/ai/prompt-api). A model download may be needed. For a named coding agent, select **Copy for …**, take the brief to that agent and use **Paste reply** to bring its answer back. The public site has no access to your CLI accounts.

For direct requests, follow [Develop](#develop) through `npm ci`, install and sign in to the CLI you want, then run `npm run agents` and open [the local game](http://127.0.0.1:5197/). Each **Ask** sends the displayed brief to the selected CLI and can consume provider quota. Share game data only. The [launcher](tools/agents.mjs) listens on loopback, runs one request at a time in a new temporary directory, and uses the installed CLI’s authentication. It never asks for keys in the game. Stop it with Ctrl+C.

## Can I fail an incident?

Choose the difficulty on the title screen or the mission board. Links with no difficulty open on Medium. Changing the difficulty in a paused mission uses the selected level’s own checkpoint. Your previous incident completions remain saved.

| Difficulty | Chances per incident | Clock |
| --- | --- | --- |
| [Easy](https://nikolays.github.io/PGSimCity-NightShift/?difficulty=easy) | Unlimited. Keep all points while experimenting. | No deadline |
| [Medium](https://nikolays.github.io/PGSimCity-NightShift/) | Original rules and existing checkpoints | No deadline |
| [Hard](https://nikolays.github.io/PGSimCity-NightShift/?missions&difficulty=hard) | One or two. All 16 incidents add decisions at the second console. | 1:45 to 4:00 shared across both consoles |

Hard counts only time spent in an active, unsolved terminal, including its hints and previews. Closing the terminal, hiding the tab, running through the city or reading the debrief stops the countdown. When time runs out, retry for a fresh clock. The rooftop relay cannot extend a deadline.

On Medium, **The crossing** in PG19 Study is guided. Inspect a spare, choose the wrong tool or overflow the test queue as often as you like. The console explains the result and you keep your points. On the next four incidents you have **4, 3, 2 and 2 chances**, shared across both stops of each incident. All 16 incidents have free hints. Open **Get a hint** above the evidence.

A **◆** marks a scored decision. On a limited budget, a rejected decision costs one chance and 25 points. A charged rooftop relay covers one rejection. At zero chances, **Incident failed** shows what happened and gives a clue. **Retry incident** reopens the first console with the same evidence and restores the score from the start of the incident. Elapsed time and the retry count carry over. A spent relay stays spent. The mission checkpoint is safe.

Earn 75 points for the first stop and 125 for the second. A single incident scores up to 200. Your mission saves when you advance after a completed incident. Street exercises, navigation time and boosts never reduce your score.

## Read the case file

All 32 stops offer **Read explainer** with a question, evidence, a verification step and links to PostgreSQL manuals, articles, PostgresFM and source code. After the first stop, press **E** or use the gold button to continue. You can skip reading. The first card covers what you just solved. The second adds the full case, a common mistake and the **Hard** decision if you played it. After a street challenge, press **B** or tap **Explain**.

All 16 incident reports include **PostgreSQL lab · View results**. These show observations from small disposable clusters. Follow the [technical review](POSTGRES-REVIEW.md) for exact versions, reproduction scripts, limitations and the checks behind each story. Your final mission report collects every case in that run.

To read later, open **Choose mission** and select the mission. Solved cases have a **Read explainer** row under the incident. Open it without starting another run. Escape closes the notes. Reading and opening sources leave scores and timers alone. The game remembers unlocks on this browser, independently of mission checkpoints. If local storage is unavailable, they last for the current page visit. An existing checkpoint credits earlier incidents in that mission. The archive also includes Hard notes, the first-stop recap and available street challenge notes.

## Talk to the crew

Press **T** next to a crew member. At the start, ask Mara about the spare, ask about her family, or call Uma to ask about starting with an empty server. Ask a follow-up, then visit again. The crew remember your personal replies during the run. Each of the 32 incident stages has its own questions and second opinion. **↗** marks a radio call and **↻** marks a topic you’ve heard. **Dispatch** repeats the current assignment. Conversations pause the street exercise and never spend a chance.

Ask for an eyewitness account at either stop. Each of the eight people sees the same incident from a different angle. The crew have new greetings on return visits. Look inside **Get a hint** for voice notes at the first console on Easy and during Hard decisions. Rejections, retries and successful repairs have their own replies.

Press **J** on the street to start or stop a short crew radio story. **P → Crew radio** plays the next story. Pick **Radio** in a conversation to tune in to that person’s channel. There are 80 four-line exchanges, including calls from Yui in air traffic and Rafa on the lifts. The station remembers its place between visits. Captions work with the sound off. Starting a conversation or opening a console cuts the radio feed.

## What the counters measure

- **PG19 Study** models a citywide peak of 100 ticket orders per second. Only sales advance the ticket sequence. The subscriber replays changes from all tables, including bulk imports. Other writers pause before the ticket gateway queues orders for the switch. At a steady rate, a 195 ms pause needs room for 20 orders.
- **Rush Hour** has a different gateway. It queues all 5,000 write transactions per second, including 100 ticket sales. Seat holds and inventory updates account for the rest. The exercise assumes an average of 48 KiB of WAL and 32 KiB of decoded changes per write transaction.
- **The last swap** counts 1,000 queries per second reaching the affected partition. Batch updates can change many rows per query. The copy budget counts changed rows, while the lock rehearsal counts queries delayed during the longest stall.

## Catch the rush on the way to Standby B

After upgrading the subscriber in **The crossing**, press **B** or tap **Live catch-up**. Hold **R** to follow the route while you watch the orange window. Press **B** once per wave as incoming changes start to outpace apply. A burst reserves I/O for up to 80 simulated seconds and expires at the end of the wave. Using it too early leaves the end of the wave exposed. Wait too long and the backlog grows more than 9 GiB above its lowest point.

The rehearsal compresses ten minutes into 24 seconds. In this exercise the subscriber can apply 360 MiB/s, or 720 MiB/s with external I/O capacity reserved. Incoming changes vary from 90 to 660 MiB/s. These are scenario assumptions. Successful runs carry their measured tail to the queue and cutover checks. A missed wave costs no points. Retry on the street or run the steady workload at the terminal. Pausing or talking to the crew freezes the rehearsal.

In **A silent pager**, press **B** or tap **Pager intercept** after submitting the new alarm rule. Press again for each buffer content wait. Let cleanup and mapping pass. Catch all three content modes to unlock a block-level clue from the lab replay. Each sample stays up for three seconds. A missed sample or false alarm gives a free retry. Opening the full map pauses both street exercises.

## Finding your way

**Backend Row** comes from [PGSimCity’s city plan](https://github.com/NikolayS/PGSimCity/blob/27195803d3978148d32bad4763f93eb710400d4e/src/spine/city-architecture.ts). The sixteen buildings represent backend process slots. In Night Shift, the street in front of them shares the name. Look for the amber gantry with two gold ladders.

You start on **Arrivals Ave** facing Backend Row. The street on the other side of the backend buildings is **Query Lane**. **Vacuum Way** runs along the west side of shared memory and **WAL Boulevard** runs along the east. **Replica Drive** crosses the southern approach to the standbys. Night Shift adds these labels to the existing pavement. The original north, east, south and west causeways still lead to the central plaza.

Read the green street signs at intersections or check the name under the minimap. Press **Tab** or tap the map to show all six streets. The current street is highlighted in cyan. Follow the gold route to your active console.

### Swim in the Buffer Pool

[Visit the north ramp](https://nikolays.github.io/PGSimCity-NightShift/?pool) to start a single incident next to the water without changing your mission checkpoint. From Backend Row, cross Query Lane and take the North Causeway. All four bridges have illuminated swimmer signs. Look for **Buffer Pool** in the centre of the map.

[See the view at water level](https://nikolays.github.io/PGSimCity-NightShift/buffer-pool.png). In Auto and Ultra, the pool reflects the skyline, ramp signs and wall lights. Swim toward a gate to break up its reflection, then stop and watch your wake settle. Fast keeps the moving surface and uses the sky and gate lights for reflections.

Walk down a ramp to start swimming. Use **WASD** to steer and **Shift** for a faster stroke. Tap **C** or **Dive** to stay underwater. Press **Space** or **↑** to surface. Hold the dive control and release for a short dive. Move past the shallow ramp before diving. Swim up a ramp under a gold exit sign, or tap **Swim out** or hold **R** to return to your mission.

Follow the dive log’s arrow while submerged to record a free frame, a clean page and a dirty page. A pin can coexist with a clean or dirty page. The log is optional and resets when you start a new run.

The mean waterline tracks occupied frames in PGSimCity’s representative sample. The amber ring marks the position of the model’s clock hand. The waves and rain are visual effects. It does not measure the cache hit ratio. The readout follows the tile beneath you. The simulation shows clean and dirty pages, pins and `usage_count`. Heights, swimming, and block labels are illustrative. Tiles outside the current sample have no page to inspect.

### Down to storage

[The last swap](https://nikolays.github.io/PGSimCity-NightShift/?mission=5) and [Ghost passengers](https://nikolays.github.io/PGSimCity-NightShift/?recovery&mission=3) start with a trip 52 metres below Query Lane. The links open single incidents without spending a mission checkpoint. The first takes PGSimCity’s seven flights of stairs by default. The second takes Night Shift’s service lift. Both return to Backend Row.

* Tap the gold destination button or hold **R** to take the marked route. **L** or the route button switches between the two approaches before boarding or entering the stairs.
* On foot, look for the **Storage** signs along Query Lane. The stairs are east of the lift. Press **C** or tap the lift prompt at either end. The original I/O carriers still transport pages.
* Use **Tab** for the storage plan and **Q** to inspect the nearest warehouse or the layer you’re passing. The readings come from PGSimCity’s live model. The quest console uses its own fixed evidence.

## Your shift

* Click the street to walk a short distance. Drag to look around. Click a nearby crew member to talk, or click the console to inspect it. The cursor stays free. For continuous mouse look, choose **Mouse look** or press **X**. Press **Esc** to release it.
* Move with **WASD** and turn with the left and right arrow keys. Hold **Shift** to run. The camera uses PGSimCity’s 1.7 m eye height. Running and stepping up are faster here.
* Click the gold diamond or the gold destination button to follow the route to the next stop. Use **Stop walking**, drag the view, or move manually to take over. You can also follow the gold arrows on foot. **Tab** or a tap on the minimap toggles the island view. Hold **R** for guided running. Press **Space** to jump or catch a speed boost as a blue ring turns green. A boost lasts three seconds.
* Walk around the crew. A direct approach stops at arm’s length. You can slide past a shoulder, and passing workers wait if you stand in their way. The guide takes you around patrol routes.
* Press **P** for separate **Steps**, **Ambience** (local sounds) and **Voices** switches. The game remembers each choice. Listen for wet patches, loose stone, the ring of the footbridges and a change in echo halfway down the storage stairs. Crew members have their own footsteps. **V** silences speech alone. **M** mutes the entire game.
* Listen for the train above Backend Row, typing at the Query Lab, water at the buffer pool, and gulls by Standby B. Sounds fade as you move away. The ticket printer samples commits in the street simulation, the archive printer follows archived WAL segments, and the maintenance motor waits for an active autovacuum worker. These cues illustrate activity. Use the mission consoles for diagnostic evidence.
* Mara calls over the radio once at each new objective. **V** switches spoken dialogue on or off while running or talking. **P** shows the full dispatch.
* Press **T** near the crew or tap their name. Choose a question or a reply. Each one names the person who will answer. End the conversation with **T** or Escape. Each of the eight characters has a pre-rendered synthetic voice. Every line has subtitles. Use **Replay** to hear the line again, or press **V** for text only. The game saves this preference separately from the city audio. Red mechanical mites mark a faulty terminal.
* At either gold ladder on the front of the BACKEND ROW sign, press **C** or tap Climb. Walk to the cyan relay in the middle of the catwalk to cover one 25-point penalty. Move to either end and press **C** to descend, or hold **R** to return to the route.
* Press **E** within three metres of a console. Click the controls or use Tab and Enter. In Original Shift, use **1**, **2** or **3** to choose an action. Sample again when prompted. In the Query Lab, click a budget to measure the effect before applying it.
* **Q** or the Traffic button labels visible pods with their backend PIDs. Blue pods carry SQL requests. Green pods bring back results. Red pods hover at blocked backends. The simulation supplies query, result and buffer events. The game samples busy routes and uses illustrative flight times.
* Watch the kiosk and its six miniature drones while you work. The signal changes as you make decisions and the station stays green when you clear it. Larger screens show the street next to the controls. Tall phones keep a view above them. Press **Q** on the street to see the current route and reading. Open **City traffic** in a console to compare the impact of different actions. On wide screens it opens alongside the controls. Queue lengths and delays come from the exercise. Each miniature drone represents part of the display and has no backend PID.
* The upper-right counter shows the frame rate while the city is running. The title screen idles at up to 30 FPS. Press **G** or click the counter to cycle through **Auto**, **Fast** and **Ultra**. Your browser remembers the choice. Auto keeps HDR lighting, rain, bloom and street reflections, adjusts the 3D resolution under load and keeps the HUD at display resolution. Fast skips bloom and the reflected city. Ultra uses the full effects and up to 2× display scale.
* **Esc** releases mouse look, closes the active panel or pauses street play. **P** also opens Pause. Use **Bloom** there to switch off halos. The game saves that setting. Sound defaults on after a browser gesture. The title-screen trailer plays with stereo sound and respects mute. **M** toggles sound and **F** toggles fullscreen. On touchscreens, use the left stick, swipe on the right and use the on-screen buttons.

## PostgreSQL 19 field guide

Open **PostgreSQL lab · View results** after each PG19 incident to see observations from small reproducible databases. [The verification notes](#checking-the-lessons) link each case to PostgreSQL source and explain what the tests cover.

The city simulates the mission clusters. Your SQL runs in a separate PostgreSQL 19 WASM database in this tab. Backlogs, identifiers, table priorities, evidence and maintenance windows vary with the run. The numbers in the capacity exercises illustrate trade-offs. No production benchmark or zero-downtime guarantee is implied.

1. **The crossing** begins with a spare physical standby, a single database with keyed tables and a DDL freeze. The [18 pg_createsubscriber utility](https://www.postgresql.org/docs/18/app-pgcreatesubscriber.html), primary and standby must share a major version. Use the free **pg_createsubscriber --dry-run** preview at Backend Row, then convert on 18 and [upgrade the subscriber](https://www.postgresql.org/docs/19/pgupgrade.html) while blue serves. The city assumes a compatible filesystem for clone mode. The small database rehearsal uses default copy mode. The model subtracts incoming changes from apply capacity. It reserves a durable queue for a brief write pause, checks the last commit marker, transfers sequence state and switches to one writer. [REFRESH SEQUENCES](https://www.postgresql.org/docs/19/logical-replication-restrictions.html) cannot solve this 18-publisher case. A real migration also needs an application-specific consistency check, rollback path and load rehearsal.
2. **A silent pager** covers [new Buffer events](https://www.postgresql.org/docs/19/monitoring-stats.html). A second instrumented trace supplies page-level data. The wait events alone do not identify a particular heap or page.
3. **The empty train** compares NULL-sensitive passenger filters with a clean, constrained exclusion table. The [PostgreSQL 19 optimizer](https://www.postgresql.org/docs/19/release-19.html) can transform eligible NOT IN predicates into anti joins. The exact plan depends on costs. [Hard mode](https://nikolays.github.io/PGSimCity-NightShift/?mission=3&difficulty=hard) adds 17 historic violations on a 2.4 TiB live table. [PG18 added NOT VALID for NOT NULL](https://www.postgresql.org/docs/18/release-18.html). Add the named constraint, commit promptly, repair old rows, then [validate separately](https://www.postgresql.org/docs/19/sql-altertable.html).
4. **The night crew** uses [autovacuum scores](https://www.postgresql.org/docs/19/monitoring-stats.html) with one idle worker, a fixed snapshot and no competing launches. [Parallel autovacuum](https://www.postgresql.org/docs/19/runtime-config-vacuum.html) can accelerate eligible index work. The timing exercise assumes free workers and sufficient indexes.
5. **The last swap** tests [native REPACK (CONCURRENTLY)](https://www.postgresql.org/docs/19/sql-repack.html) eligibility, disk and change volume. A busy [catch-up phase](https://www.postgresql.org/docs/19/progress-reporting.html) can include waiting for ACCESS EXCLUSIVE. While the final ACCESS EXCLUSIVE request waits behind a reader, later requests can queue. If that attempt times out, PG19 loses the native rewrite. The [proposed manual warning](https://www.postgresql.org/message-id/CAM527d_Uc0yRTBHQWCz5vGg%2BpOeGxW7Bt5hkcirLmSCntCD6Qg%40mail.gmail.com) explains why the wait itself matters. The scenario draws on [PostgresFM’s REPACK episode](https://postgres.fm/episodes/postgres-19-repack-concurrently-rip-pg_repack/transcript). Its timings are invented for the game. In [Hard mode](https://nikolays.github.io/PGSimCity-NightShift/?mission=5&difficulty=hard), compare a lost 20-minute rewrite with an outage behind a 60-second reader. The model assumes a cleared setup window and sufficient disk and replay capacity for a compatible pg_repack build. It models the [extension’s savepoint loop](https://github.com/reorg/pg_repack/blob/bdf2ce2b53b7faa5963dc0c3d0b6405d98ff1c01/bin/pg_repack.c#L2044) in isolation. The longest single stall assumes one blocker, instant queue drainage between tries and 90 ms for the successful swap. Actual application stalls can exceed this. The extension still needs exclusive locks.

### More missions

Rush Hour uses PostgreSQL 18 wait names. See PostgresFM on [Locks](https://postgres.fm/episodes/locks) and [LWLocks](https://postgres.fm/episodes/lwlocks). The [pg_repack extension](https://reorg.github.io/pg_repack/) has different mechanics from native REPACK. In this exercise a reader delays the swap and the operator refuses to terminate the reader.

Recovery Lab runs the PGSimCity restore drill, then uses two isolated salvage models. [pg_resetwal](https://www.postgresql.org/docs/18/app-pgresetwal.html) and [pg_surgery](https://www.postgresql.org/docs/18/pgsurgery.html) are last-resort tools that can cause permanent damage. The game preserves originals and tests exports on fresh copies against independent evidence. It contains no executable salvage commands.

### Original Shift

Every original case starts from a reproducible PGSimCity scenario. The visual world runs a slower copy of the workload for ambient activity. Each terminal samples an isolated model so time spent walking cannot clear the incident. You can compare two readings five model seconds apart and run repeatable trials of a fixed plan. At recovery, the game changes a simulation setting or submits a scenario decision, advances the simulation, and checks the result.

The original mission buttons operate the PGSimCity model. You can experiment separately in the SQL window. The examples use PostgreSQL 18 terminology. In particular, the lock scenario models one direct blocker, the memory trial changes the model workload globally while the SQL answer scopes the real setting to a transaction, and the standby gap measures local replay backlog. The route arrows and boost rings are game controls.

| District | Investigation | PostgreSQL 18 reference |
| --- | --- | --- |
| Backend Row | Identify the blocker and release the abandoned transaction | [Information functions](https://www.postgresql.org/docs/18/functions-info.html) and [server signaling](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-SIGNAL) |
| Maintenance Yard | Find the snapshot preventing tuple cleanup | [Routine vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html) |
| Query Lab | Recognize a sort spill and constrain the scope of a memory change | [Resource consumption](https://www.postgresql.org/docs/18/runtime-config-resource.html) and [SET](https://www.postgresql.org/docs/18/sql-set.html) |
| WAL Archive | Spot failing archive attempts and verify recovery | [Archiver statistics](https://www.postgresql.org/docs/18/monitoring-stats.html#MONITORING-PG-STAT-ARCHIVER-VIEW) |
| Standby B | Separate WAL receipt from replay | [Recovery control functions](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL) |

## Checking the lessons

[The database rehearsal](tools/rehearse.sh) runs on disposable PostgreSQL 18.7 and 19.0 clusters. These are the source references and observed results behind the PG19 debriefs.

| Incident | PostgreSQL implementation | What the small test checks |
| --- | --- | --- |
| The crossing | [18 conversion](https://github.com/postgres/postgres/blob/REL_18_7/src/bin/pg_basebackup/pg_createsubscriber.c), [19 upgrade checks](https://github.com/postgres/postgres/blob/REL_19_0/src/bin/pg_upgrade/check.c), [sequence refresh](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/subscriptioncmds.c) | The upgraded subscriber receives 64 more rows. An unlogged table stays empty. Sequence refresh rejects the PG18 publisher. An insert collides until the test transfers the source sequence state. |
| A silent pager | [Wait events](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/utils/activity/wait_event_names.txt) | The catalogs show the old PG18 event, three PG19 content lock modes, a pin cleanup wait and a separate mapping LWLock. The layout benchmarks in the game are synthetic. |
| The empty train | [Planner](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/optimizer/plan/subselect.c) | The three passenger filters admit 0, 0 and 9,999 rows on both versions. The cleaned and constrained PG19 fixture gives a hash anti join. A different plan can be valid on other data. |
| The night crew | [Scheduling](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/postmaster/autovacuum.c), [parallel index work](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/vacuumparallel.c) | A table with routine autovacuum disabled scores 4.7 with both work flags false. The default parallel cap is zero. The crew exercise assumes equal index costs, leader participation and no cost delays. |
| The last swap | [REPACK](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack.c), [worker](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/repack_worker.c) | PG19 rejects a partitioned parent, a transaction block and replica identity FULL. The test watches the final lock wait, timeout and successful retry. A snapshot taken before the rewrite first reads the leaf after commit and sees zero rows. A fresh snapshot sees all 10,000. |

The PG18 checks also reproduce a reader queued behind waiting DDL and examine the idle holder’s snapshot. The recovery checks compare plain and tar backups, run a read-only pg_resetwal preview and exercise pg_surgery across rollback on a fresh six-row heap. The optional pg_repack build adds a separate extension check. No rehearsal forces a WAL reset, injects physical corruption or simulates the full load on a real server. Treat capacity estimates, lock durations and traffic forecasts as game inputs.

## Develop

Use Node.js 22.18 or newer. Clone with `--recurse-submodules` or run `git submodule update --init --depth 1` in this checkout. Run `npm ci`, then `npm run dev`. Run `npm test`, `npm run typecheck` and `npm run build` before publication. The static build uses relative URLs. GitHub Pages serves the build and the MP4 from the root of the separate **gh-pages** branch. Keep the MP4 and the street directory when refreshing the build.

The Night Express loading screen shows the [original game illustration](public/night-express.webp) with a small inline preview while the full artwork downloads. The illustration was made with OpenAI image generation. Its [prompt](tools/night-express.txt) is included for reference. The five stops track engine startup, district geometry, texture downloads, lighting and first render. No timer delays entry. Reduced motion turns off the rain, pulse and crossfade. **Reload game** appears on failure or after 15 seconds of loading. Publish `dist/night-express.webp` and `dist/night-shift-intro.mp4` with the build. The 720p opening and the 1080p replay use the same cut. The opening streams only when shown. On a failed video request or six seconds of buffering, the game continues on the loading screen or title.

The browser checks use the gated Chrome driver in the original PGSimCity checkout. Set `CHROME_BIN` to the browser executable and `PGSIMCITY` to the absolute path of the upstream submodule. The optional integration check `bash tools/rehearse.sh` uses local PostgreSQL 18 and 19 binaries (set `PG18_BIN` and `PG19_BIN` outside Apple Silicon Homebrew). The PG18 installation must include the pg_surgery contrib extension. It creates its own temporary socket-only primary, derives a standby, converts it with 18, upgrades it with 19, checks apply and sequence drift, prints the two query plans and tests a blocked concurrent REPACK followed by a successful retry. The fixture has 10,000 initial rows. The test also checks the locks for staged NOT NULL on both versions. It uses no existing data directory and removes its own test clusters on exit.

To check extension retries, optionally set `PG_REPACK_BUILD` to the absolute path of a compatible source tree compiled against the same PG19 installation. The rehearsal stages the extension control and SQL files in the temporary workspace. It introduces a reader during the 600,000-row copy, waits for lock retries, and checks both the reader’s result and the final heap. The lab used pg_repack 1.5.3 at commit `bdf2ce2`.

Run `bash tools/verify-slots.sh` for the five Original Shift checks, including archive failure and replay lag. Run `bash tools/verify-rush.sh` for a small logical migration from PostgreSQL 17 to 18. Set `PG17_BIN` and `PG18_BIN` to point to their binary directories if needed. Like the main rehearsal, both scripts create only disposable socket-only servers. Run `node tools/check-reading.mjs` with an internet connection and curl to verify the reference URLs, documentation anchors and source line ranges.

The launch check runs the opening upgrade with the keyboard, or with clicks when the URL includes `&click`. Use `&roam` at 1366 × 768 for the free-cursor check. It exercises the street, a crew member, dragging, stopping, the route marker, a kiosk, and resuming from Pause.

With the game running on port 5173, run the following commands from this repository.

```sh
CDP_PORT=9647 CDP_SEQUENCE=tools/launch.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?pg19&click&mux' /tmp/workstation.png 3000 1366 768
CDP_PORT=9648 CDP_SEQUENCE=tools/launch.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?pg19&brief' /tmp/brief.png 3000 1366 768
CDP_PORT=9649 CDP_SEQUENCE=tools/launch.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?pg19&click' /tmp/launch.png 3000 1366 768
CDP_PORT=9650 CDP_SEQUENCE=tools/advanced.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?pg19' /tmp/campaign.png 3000 1280 800
CDP_PORT=9651 CDP_SEQUENCE=tools/life.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?film' /tmp/crew.png 4000 1280 800
CDP_PORT=9652 CDP_SEQUENCE=tools/touch.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?play' /tmp/touch.png 3000 820 540
CDP_PORT=9653 CDP_SEQUENCE=tools/focus.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?play' /tmp/focus.png 3000 960 640
CDP_PORT=9654 CDP_SEQUENCE=tools/walk.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?play' /tmp/walk.png 3000 960 640
CDP_PORT=9655 CDP_SEQUENCE=tools/missions.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?play' /tmp/missions.png 3000 390 844
CDP_PORT=9656 CDP_SEQUENCE=tools/desk.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?difficulty=hard' /tmp/desk.png 3000 1280 800
```

Serve the built `dist` directory with `npx vite preview`. Run `tools/opening.mjs` against the root URL in a fresh Chrome driver profile to check opening playback, sound, skipping, mission selection, direct visits and video failure. For the following game and audio checks use `?play` to bypass the trailer.

Run `tools/loading.mjs` as the Chrome sequence to test the preloader. This check throttles a cold load, interrupts three requests in the isolated browser and verifies recovery, another visit and entry into play with reduced motion. The intentional interruptions produce network errors in the console.

To compare frame times, run `tools/benchmark.mjs` as the sequence in the same Chrome driver with hardware acceleration enabled. Run one browser at a time. The default run uses a 1512 × 900 viewport at device scale 2, starts a shift, follows the route and turns. Use `?pg19&bench=laptop` for 1366 × 768 at scale 1 with 2× CPU slowdown or `?pg19&bench=phone` for 390 × 844 at scale 3 with touch and 4× CPU slowdown. Both profiles use the host GPU. It records independent animation frame timings, the 95th percentile frame time in milliseconds, the internal resolution and the last FPS reading. The meter averages rendered frames over at least 750 ms, excluding time spent in other tabs and dialogs.

Run `tools/pool-play.mjs` on `?pool` to measure swimming and floating, check a dive and return, and compare the surface in Fast, Ultra and Auto. Use `?pool&bench=phone` for the same touch and CPU emulation as the frame benchmark. Run `tools/swimming.mjs` on the development URL `?film&pg19` to test all four ramps and the guided paths back to the street.

Use `?pg19&surge` to exercise both optional street challenges, including failures, retries, a pause, the handoff to the queue and the extra lab clue. Use `?tryLevels` with `tools/missions.mjs` for the preloader, Easy retries and Hard countdown. Use `?difficulty=hard` with `tools/advanced.mjs` and `tools/walk.mjs` for the extra decisions. The mission picker test deliberately loses at the second REPACK stop and checks retry and checkpoint isolation. Run the advanced sequence again with `?rush` and `?recovery`. The archived street prototype retains its original bundle. Its entry page loads `tools/street-audio.js` to activate the existing sound control on the first gesture.

### Loading music

The entry script synthesizes the 16-bar score in `src/introScore.ts` using Web Audio. It schedules several bars ahead so the score keeps playing while the city builds. The standalone MP3 is only for listening outside the game. Recreate it with the Chrome driver using `tools/intro-export.mjs` against the Vite development server with `?film`. This requires FFmpeg. Use `tools/intro.mjs` against the preview build to check play, mute, the fade, and the transition to the first dispatch on desktop and mobile layouts.

### District sounds

The browser loads two compressed files in the background. Footsteps follow the surface, speed and wet patches in the pavement texture. Each group shuffles its samples and avoids recent repeats. Short local sounds play once with quiet intervals. Distance controls level and filtering. Listen for passing query pods, the lift starting and braking, and disk activity in storage. SQL requests, results, buffer requests and buffer returns have separate motor sounds. The nearest approaching flight determines the sound, with a short pitch shift near the predicted closest point. Lock markers stay silent. All gameplay audio stays centered.

The [credits](public/NOTICE.txt) list the sources. To rebuild the MP3 files and cue offsets, install NumPy, SciPy and FFmpeg and run `python3 tools/districts.py /path/to/recordings` and `python3 tools/footsteps.py /path/to/recordings`. Use `tools/mix.mjs` to check the separate layers, quiet intervals and left/right balance in Chrome.

### Crew voices

The game fetches short MP3s as needed. There are 970 voiced lines, including 12 hidden dialogue lines, 256 eyewitness accounts, 96 extra greetings, 96 console responses and 320 lines of crew radio. The speech model runs only during production. The dialogue, subtitles and radio assignments live in `src/dialogue.ts`, `src/threads.ts` and `src/radio/`. Rook and Uma have distinct Indian English voices. Ivo’s Eastern European accent is an approximation using phoneme adjustments over a blended synthetic voice. Sola speaks English with a French accent. Teo, the signal runner in blue, speaks with an Italian accent. The two guest roles use synthetic approximations of Japanese and Brazilian Portuguese accents in English. After editing a line, regenerate its clip with Python 3.12, FFmpeg, Node.js and the [Kokoro ONNX model files](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1). From the project root, the following commands regenerate Mara’s first greeting.

```sh
lab=$(mktemp -d)
python3.12 -m venv "$lab/runtime"
"$lab/runtime/bin/pip" install kokoro-onnx==0.6.1
gh release download model-files-v1.1 --repo thewh1teagle/kokoro-onnx --dir "$lab" --pattern kokoro-v1.0.onnx --pattern voices-v1.0.bin
"$lab/runtime/bin/python" tools/voices.py "$lab" crew-0-0
```

Omit the final clip name to render all lines. Run `npm test` to check coverage. Use `tools/audio.mjs` with the Chrome driver against a build that includes the trailer to check playback, muting, interruptions and return visits. Run `tools/mix.mjs` against the production build to measure city sound and speech independently during movement and after muting. Use `tools/contacts.mjs` with the development URL `?film&pg19` to check crew contacts, patrols and guided routes. Use `tools/swimming.mjs` with the same URL to check all four causeways, dives and guided exits.

### Trailer

The 54-second trailer starts above PGSimCity’s elephant-shaped shoreline. One shot passes the original Home view at 3.5 seconds, dives between the arcades and passes under the train line. Teo speaks at street level at 8.5 seconds. The traffic, dialogue, cutover and two lock timeouts come from the game. At 43.5 seconds, Teo introduces the [Scary Patch Contest](https://nikolays.github.io/PGSimCity-NightShift/?graveyard). The camera glides through the gate and stops at the SQL/PGQ memorial. The title lands at 49.5 seconds. A swept camera check runs against expanded city solids. Depth checks and up to six sub-frame exposures per frame cover the fast part of the descent. Capture controls are available only in development.

Picture and sound share the 24 fps timeline in `tools/cues.json`. Frame −144 is the start of the movie and the output files run from 0000.jpg through 1295.jpg. The instrumental score uses a stereo Eleven Music performance, directed with [this composition plan](tools/orchestra.json). The private production take is an input to the mix. The six-second graveyard passage reprises the opening piano above a low chord from that take. A slowed strike of the station bell accompanies the light on the memorial. A fresh performance needs its own timing anchors in `tools/score.py`. No music account or API key is needed to play the game or watch the trailer. The mix uses Python 3, NumPy, SciPy, Rubber Band 4 and FFmpeg. The crew, footsteps, station sounds and train use the game’s audio banks.

For a new capture, put the instrumental take at `frames/descent/descent.mp3` and use a fresh frames directory.

```sh
mkdir -p frames/feature
CDP_PORT=9655 CDP_SEQUENCE=tools/trailer.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?film&pg19' frames/feature/trailer.png 5000 1920 1080
python3 tools/score.py frames/score.wav frames/descent/descent.mp3
ffmpeg -framerate 24 -i 'frames/feature/%04d.jpg' -i frames/score.wav -vf 'scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -crf 16 -maxrate 11500k -bufsize 18M -c:a aac -b:a 192k -movflags +faststart night-shift.mp4
color='flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p'
ffmpeg -framerate 24 -i 'frames/feature/%04d.jpg' -vf "scale=1280:720:$color" -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -preset slow -b:v 1240k -passlogfile frames/intro -pass 1 -an -f null /dev/null
ffmpeg -framerate 24 -i 'frames/feature/%04d.jpg' -i frames/score.wav -vf "scale=1280:720:$color" -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -preset slow -b:v 1240k -passlogfile frames/intro -pass 2 -c:a aac -b:a 150k -movflags +faststart public/night-shift-intro.mp4
```

## Credits

[Apache 2.0](LICENSE). See [notices](public/NOTICE.txt) for third-party licenses. Materials use [Poly Haven](https://polyhaven.com/license) CC0 assets. This independent educational project is unaffiliated with the PostgreSQL project or Electronic Arts.
