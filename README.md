# PGSimCity • Night Shift

[Play in your browser](https://nikolays.github.io/PGSimCity-NightShift/) · [Watch the gameplay trailer (MP4, 33 s)](https://nikolays.github.io/PGSimCity-NightShift/night-shift.mp4)

[![Night Shift, a first-person PostgreSQL adventure](public/trailer.jpg)](https://nikolays.github.io/PGSimCity-NightShift/night-shift.mp4)

Ticket sales have stopped. You are the DBA on call. Cross the city, find each numbered console, and work out what the data tells you before you intervene.

This is a standalone first-person game inspired by [PGSimCity](https://github.com/NikolayS/PGSimCity). It borrows the idea of PostgreSQL mechanisms as districts and uses original street-level geometry, interactions and audio. The game runs locally in a WebGL 2 browser. No database connection is required.

## Your shift

Move with **WASD**, look with the mouse or left and right arrows, hold **Shift** to run and press **Space** to jump. If mouse capture is unavailable, drag the view. Use **E** near a console and **1**, **2** or **3** to select an action. **P** pauses. **M** toggles sound and **F** toggles fullscreen. On a phone, use the left stick, swipe to look, and tap the on-screen buttons.

The map points north. Follow the gold route around the buildings to the pulsing terminal. You earn 75 points for a diagnosis and 125 for a recovery. Rejected actions deduct 25 from your total. Each recovery is saved locally when you move to the next incident.

## What the instruments mean

These are scripted PostgreSQL 18 exercises with fictional readings, accelerated outcomes and a fixed set of choices. SQL appears as text. No command is executed. Session ownership, workload budgets and authorization are case-specific. The physical routes are for navigation and do not represent data flow.

| District | Investigation | PostgreSQL 18 reference |
| --- | --- | --- |
| Backend Row | Identify the blocker and release the abandoned transaction | [Information functions](https://www.postgresql.org/docs/18/functions-info.html) and [server signaling](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-SIGNAL) |
| Vacuum Yard | Find the snapshot preventing tuple cleanup | [Routine vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html) |
| Query Lab | Recognize a sort spill and constrain the scope of a memory change | [Resource consumption](https://www.postgresql.org/docs/18/runtime-config-resource.html) and [SET](https://www.postgresql.org/docs/18/sql-set.html) |
| WAL Archive | Spot failing archive attempts and verify recovery | [Archiver statistics](https://www.postgresql.org/docs/18/monitoring-stats.html#MONITORING-PG-STAT-ARCHIVER-VIEW) |
| Standby Pier | Separate WAL receipt from replay | [Recovery control functions](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL) |

## Develop

Use Node.js 22.18 or newer. Run `npm ci`, then `npm run dev`. Run `npm test`, `npm run typecheck` and `npm run build` before publication. The static build uses relative URLs. GitHub Pages serves the build and the MP4 from the root of the separate **gh-pages** branch. Keep the MP4 when refreshing the build.

The browser checks use the gated Chrome driver in the original PGSimCity checkout. Set `CHROME_BIN` to the browser executable and `PGSIMCITY` to that checkout. With the game running on port 5173, run the following commands from this repository.

```sh
CDP_PORT=9654 CDP_SEQUENCE=tools/walk.mjs node "$PGSIMCITY/tools/shoot.mjs" http://127.0.0.1:5173/ /tmp/walk.png 3000 960 640
```

The trailer combines directed camera moves, in-game navigation and console choices. The capture controls are available only in development. The original score uses Python 3 with NumPy and SciPy. To render the trailer with FFmpeg, use a fresh frames directory.

```sh
mkdir -p frames
CDP_PORT=9655 CDP_SEQUENCE=tools/trailer.mjs node "$PGSIMCITY/tools/shoot.mjs" 'http://127.0.0.1:5173/?film' frames/trailer.png 5000 1920 1080
python3 tools/score.py frames/score.wav
ffmpeg -framerate 24 -i 'frames/%04d.jpg' -i frames/score.wav -vf 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -crf 17 -maxrate 7500k -bufsize 10M -c:a aac -b:a 192k -movflags +faststart night-shift.mp4
```

## Credits

[Apache 2.0](LICENSE). See [notices](public/NOTICE.txt) for third-party licenses. Materials use [Poly Haven](https://polyhaven.com/license) CC0 assets. This independent educational project is unaffiliated with the PostgreSQL project or Electronic Arts.
