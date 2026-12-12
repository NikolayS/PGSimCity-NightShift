# PGSimCity • Night Shift

[Play in your browser](https://nikolays.github.io/PGSimCity-NightShift/) · [Watch the gameplay trailer (MP4, 33 s)](https://nikolays.github.io/PGSimCity-NightShift/night-shift.mp4)

[![Night Shift, a first-person PostgreSQL adventure](public/trailer.jpg)](https://nikolays.github.io/PGSimCity-NightShift/night-shift.mp4)

Ticket sales have stopped. You are the DBA on call. Cross the city, find each numbered console, and work out what the data tells you before you intervene.

Night Shift builds on [PGSimCity v0.59.2](https://github.com/NikolayS/PGSimCity/tree/27195803d3978148d32bad4763f93eb710400d4e). The browser loads the original island outline, district and building factories, access bridges, underground storage, collision engine, and simulation. Night Shift adds rain, reflective paving, trains, street furniture, infill towers, shopfronts and mission consoles. The game and all model runs stay in the browser.

[The earlier street-grid edition](https://nikolays.github.io/PGSimCity-NightShift/street/) remains playable separately. Its [source](https://github.com/NikolayS/PGSimCity-NightShift/tree/ab1d9e9) and save slot are independent.

## Your shift

* Move with **WASD**. Hold **Shift** to run. Look with the mouse, drag, or use the left and right arrow keys. The camera uses PGSimCity’s 1.7 m eye height. Running and stepping up are faster here.
* Follow the gold arrows. **Tab** or a tap on the minimap toggles the island view. Hold **R** for guided running. Press **Space** to jump or catch a speed boost as a blue ring turns green. A boost lasts three seconds.
* Press **E** within three metres of a console. Use **1**, **2** or **3** to choose an action. Sample again when prompted. In the Query Lab, click a budget to measure the effect before applying it.
* **Q** or the Traffic button labels visible pods with their backend PIDs. Blue pods carry SQL requests. Green pods bring back results. Red pods hover at blocked backends. The simulation supplies query, result and buffer events. The game samples busy routes and uses illustrative flight times.
* The upper-right counter shows the frame rate while the city is running. Press **G** or click the counter to cycle through **Auto**, **Fast** and **Ultra**. Your browser remembers the choice. Auto keeps HDR lighting, rain, bloom and street reflections, adjusts the 3D resolution under load and keeps the HUD at display resolution. Fast skips bloom and the reflected city. Ultra uses the full effects and up to 2× display scale.
* **P** or the pause button pauses play. Escape releases the mouse or closes an open panel. Click the street to capture the mouse again. **M** toggles sound and **F** toggles fullscreen. On touchscreens, use the left stick, swipe on the right and use the on-screen buttons.
* Earn 75 points for a diagnosis and 125 for verified recovery. Rejected actions cost 25. Navigation time and boosts are tracked separately. Moving to the next incident saves a local checkpoint.

## What the instruments mean

Every case starts from a reproducible PGSimCity scenario. The visual world runs a slower copy of the workload for ambient activity. Each terminal samples an isolated model so time spent walking cannot clear the incident. You can compare two readings five model seconds apart and run repeatable trials of a fixed plan. At recovery, the game changes a simulation setting or submits a scenario decision, advances the simulation, and checks the result.

No SQL executes. The examples use PostgreSQL 18 terminology. In particular, the lock scenario models one direct blocker, the memory trial changes the model workload globally while the SQL answer scopes the real setting to a transaction, and the standby gap measures local replay backlog. The route arrows and boost rings are game controls.

| District | Investigation | PostgreSQL 18 reference |
| --- | --- | --- |
| Backend Row | Identify the blocker and release the abandoned transaction | [Information functions](https://www.postgresql.org/docs/18/functions-info.html) and [server signaling](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-SIGNAL) |
| Maintenance Yard | Find the snapshot preventing tuple cleanup | [Routine vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html) |
| Query Lab | Recognize a sort spill and constrain the scope of a memory change | [Resource consumption](https://www.postgresql.org/docs/18/runtime-config-resource.html) and [SET](https://www.postgresql.org/docs/18/sql-set.html) |
| WAL Archive | Spot failing archive attempts and verify recovery | [Archiver statistics](https://www.postgresql.org/docs/18/monitoring-stats.html#MONITORING-PG-STAT-ARCHIVER-VIEW) |
| Standby B | Separate WAL receipt from replay | [Recovery control functions](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL) |

## Develop

Use Node.js 22.18 or newer. Clone with `--recurse-submodules` or run `git submodule update --init --depth 1` in this checkout. Run `npm ci`, then `npm run dev`. Run `npm test`, `npm run typecheck` and `npm run build` before publication. The static build uses relative URLs. GitHub Pages serves the build and the MP4 from the root of the separate **gh-pages** branch. Keep the MP4 and the street directory when refreshing the build.

The browser checks use the gated Chrome driver in the original PGSimCity checkout. Set `CHROME_BIN` to the browser executable and `PGSIMCITY` to the absolute path of the upstream submodule. With the game running on port 5173, run the following commands from this repository.

```sh
CDP_PORT=9652 CDP_SEQUENCE=tools/touch.mjs node "$PGSIMCITY/tools/shoot.mjs" http://127.0.0.1:5173/ /tmp/touch.png 3000 820 540
CDP_PORT=9653 CDP_SEQUENCE=tools/focus.mjs node "$PGSIMCITY/tools/shoot.mjs" http://127.0.0.1:5173/ /tmp/focus.png 3000 960 640
CDP_PORT=9654 CDP_SEQUENCE=tools/walk.mjs node "$PGSIMCITY/tools/shoot.mjs" http://127.0.0.1:5173/ /tmp/walk.png 3000 960 640
```

To compare frame times, run `tools/benchmark.mjs` as the sequence in the same Chrome driver with hardware acceleration enabled. Run one browser at a time. The benchmark uses a 1512 × 900 viewport at device scale 2, starts a shift, follows the route and turns. It records independent animation frame timings, the 95th percentile frame time in milliseconds, the internal resolution and the last FPS reading. The meter averages rendered frames over at least 750 ms, excluding time spent in other tabs and dialogs.

The trailer combines directed camera moves, in-game navigation and console choices. Continuous camera moves check for intersections with the city's solid geometry. A depth pass checks for objects close to the lens and controls the focus. The capture controls are available only in development. The original score uses Python 3 with NumPy and SciPy. To render the trailer with FFmpeg, use a fresh frames directory.

```sh
mkdir -p frames/feature
CDP_PORT=9655 CDP_SEQUENCE=tools/trailer.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?film' frames/feature/trailer.png 5000 1920 1080
python3 tools/score.py frames/score.wav
ffmpeg -framerate 24 -i 'frames/feature/%04d.jpg' -i frames/score.wav -vf 'scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -crf 16 -maxrate 11500k -bufsize 18M -c:a aac -b:a 192k -movflags +faststart night-shift.mp4
```

## Credits

[Apache 2.0](LICENSE). See [notices](public/NOTICE.txt) for third-party licenses. Materials use [Poly Haven](https://polyhaven.com/license) CC0 assets. This independent educational project is unaffiliated with the PostgreSQL project or Electronic Arts.
