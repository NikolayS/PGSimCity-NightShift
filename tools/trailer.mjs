// A deterministic 24 fps sequence for the local development build, using the PGSimCity capture driver.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
function setup(c, voices) {
  const { cameraPose, player, shift, city, setMode, play, at, terminal } = window.studio
  // Sampling at 24 fps is a creative choice. Keep adaptive resolution out of offline capture.
  city.gfx.setQuality('ultra')
  const draw = city.gfx.render
  city.gfx.render = (dt) => draw(dt, 1 / 60)
  const lens = window.studio.lens()
  const aerial = window.studio.aerial()
  const fire = (code, type = 'keydown') => dispatchEvent(new KeyboardEvent(type, { code }))
  function walk(seconds) {
    while (seconds > 1e-5) {
      const dt = Math.min(0.015, seconds)
      window.studio.simulate(dt)
      seconds -= dt
    }
  }
  const style = document.createElement('style')
  style.textContent = `
    *{transition:none!important}
    .stripe{position:fixed;background:#020509;height:6.1vh;left:0;right:0;z-index:10}
    #copy{position:fixed;z-index:7;bottom:16vh;left:7.6vw;text-shadow:0 5px 32px #000}
    #copy small{font-size:23px;letter-spacing:5px;display:block;margin-bottom:21px}
    #copy div{font:800 118px/.92 "Barlow Condensed";transform:skew(-8deg);letter-spacing:-.012em}
    #copy em{font-style:normal;color:var(--amber)}
    #copy p{font:500 27px var(--mono);letter-spacing:1px;margin:38px 0 0}
    #fade{position:fixed;inset:0;background:#020509;z-index:12;pointer-events:none}
    #scrim{position:fixed;inset:0;z-index:6;background:linear-gradient(0deg,#020b18c9,transparent 65%),linear-gradient(90deg,#020a16c7,transparent 80%)}
    #panel{zoom:1.31} #panel:has(#bench){zoom:1.17} #scope,#fps{display:none} #panel .option.hot{border-color:var(--amber);background:#514023}
    #task,#clock,body[data-mode=play] header{top:9vh}#map,#keys{bottom:10vh}
    #brief,#interact,#keys{display:none}
    #copy.right{left:53vw;bottom:31vh}
    #copy.right div{font-size:5.8vw}
    #copy.end div{font-size:18vh!important}
    #copy.end{bottom:21vh!important}
    #flare{position:fixed;inset:0;pointer-events:none;z-index:8;mix-blend-mode:screen}
    #meter{position:absolute;z-index:8;right:4vw;bottom:13vh;color:var(--amber);width:17vw;font:500 1.55vw var(--mono);text-align:right}
    #meter div{height:6px;margin-top:14px;background:var(--amber);box-shadow:0 0 14px #ffbb53}
    #panel{zoom:1.3;max-height:64vh;overflow:hidden;min-width:38vw}
    #panel .actions,#recovery .meta,#recovery .steps{display:none}
    #panel .hint,#panel p{font-size:16px}
    #panel h2{font-size:44px}
    #panel:has(.pageSlots){zoom:1.21;max-height:69vh}
    #overlay{background:linear-gradient(110deg,#0006,#06132487)}
    #recovery button[aria-pressed=true]{box-shadow:inset 5px 0 #fdbb48,0 0 12px #ffc12e30}
    #hud{font-size:24px}#task,#keys,#clock,#meters,#use{zoom:1.3}
    #world{will-change:transform}
    #copy.end{bottom:25vh}
    #copy.end div{font-size:209px;line-height:.81;margin-left:15px}
    #copy.end small{margin-bottom:35px;color:white;font-size:32px}
    #copy small{color:#77ebff}
    #copy p{font-size:30px}
    #copy.end{bottom:22vh!important}
    #copy.end p em{font-size:25px;letter-spacing:1px}
    #copy.side{left:57vw;bottom:29vh;text-shadow:0 2px 20px #000}
    #copy.side div{font-size:5.8vw}
    #copy.side small{font-size:22px;letter-spacing:3px}
    #copy.side p{font:600 36px/1.2 Barlow;letter-spacing:0}
    #air{position:fixed;z-index:14;left:50%;bottom:7.8vh;transform:translateX(-50%);padding:11px 26px 12px 18px;border-left:4px solid #6ff2ff;background:linear-gradient(90deg,#010813f2,#031622df);white-space:nowrap;font:600 36px/1.15 Barlow;display:flex;align-items:center;gap:20px;box-shadow:0 5px 25px #00101a75}
    #air[hidden]{display:none}
    #air b{color:#7cecff;font:500 24px var(--mono);letter-spacing:2px}
    #air i{display:inline-block;vertical-align:middle;background:#7cecff;width:4px;margin:0 1.5px}
    #panel{position:fixed;top:46%;left:6%;transform:translateY(-50%);zoom:1.29;min-width:0;width:735px;max-height:none;overflow:visible;padding:22px 26px}
    #panel .fieldNotes,#panel .decisionKey,#panel .crewNote,#panel .handoff,#panel .explainer,#panel .meta,#panel .labResult,#panel .steps{display:none}
    #panel h2{font-size:38px;margin:8px 0}
    #panel .actions{display:none}
    #recovery{margin-top:6px}
    #panel #recovery button{min-height:32px}
    #panel :is(p,pre){margin:8px 0}
    #panel .command{font-size:16px}
    #overlay{z-index:5;background:linear-gradient(90deg,#0208129e,#03101bbb)}
    #copy.side~#fade{z-index:15}
    #meter{bottom:17vh;width:29vw;right:13.5vw;z-index:10}
    #copy.side p{max-width:36vw}
    #copy.right{bottom:35vh}
    #copy:not(.side):not(.end):not(.right){bottom:20vh}
    #copy.side small{white-space:nowrap}
    #copy.side div{font-size:5.5vw}
    #copy.side p{font-size:38px}
    #copy.side{bottom:32vh}
    #copy.side code,#copy:not(.side) code{display:block;color:#a9f5ff;letter-spacing:0;font:500 1.64vw/1.45 var(--mono);margin-top:8px}
    #copy.side div{white-space:nowrap;font-size:5vw!important}
    #copy.side p{font-size:2.08vw;margin-top:1.64vw}
    #copy small{line-height:1.25}
    #copy.side small{font-size:1.28vw!important}
    #meter{bottom:16.5vh!important;right:10.4vw!important;width:32.6vw!important}
    #panel .telemetry,.swapMemo{display:none!important}
    #air{bottom:7.4vh}
    #task{top:10vh}
    #talk,#transfer,#climb,#relay,#use,#fieldRun,#fieldAI,#panel .deskLink{display:none!important}
    #copy.chart{left:8.4vw!important;bottom:42vh!important;text-shadow:0 6px 30px #010815}
    #copy.chart div{font-size:8.1vw;letter-spacing:-.018em}
    #copy.chart small{color:#98eeff;font-size:1.41vw;letter-spacing:.295em;margin-bottom:1.25vw}
    #copy.chart small:before{content:'';display:inline-block;width:3.2vw;height:.18vw;margin:0 .92vw .44vw .44vw;background:var(--amber)}
    #copy.memorial{left:55vw;bottom:38vh!important;text-shadow:0 4px 24px #090516}
    #copy.memorial div{font-size:5.85vw}
    #copy.memorial small{font-size:1.36vw;letter-spacing:.18em;color:#dbccff}
    #scrim.memorial{background:linear-gradient(100deg,transparent 20%,#07051b29 40%,#060616c9 70%,#080717ed)}
    #districts{position:fixed;inset:0;z-index:8;pointer-events:none}
    #districts span{position:absolute;color:#e2f9ff;background:#03111cdd;border-top:.13vw solid #66dbf5;
      font:600 1.41vw/1.1 Barlow;letter-spacing:.11em;padding:.42vw .7vw .48vw .83vw;white-space:nowrap;
      transform:translate(-50%,calc(-100% - 3.6vh));box-shadow:0 .2vw 1vw #03112680}
    #districts span:after{content:'';position:absolute;left:50%;top:100%;height:3.6vh;width:.08vw;background:#91edff}
    #districts span:before{content:'';position:absolute;width:.43vw;height:.43vw;top:calc(100% + 3.35vh);left:calc(50% - .19vw);border-radius:50%;background:#b3faff;box-shadow:0 0 1vw .26vw #46dff8a3}
    #districts span:last-child{color:#151a21;background:#ffbc52;border-color:#ffe49e;text-shadow:none}
    #districts span:last-child:after,#districts span:last-child:before{background:#ffcb5c}
    #districts span:last-child:before{box-shadow:0 0 1vw .26vw #ffba3daa}
  `
  document.head.append(style)
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div class="stripe" style="top:0"></div><div class="stripe" style="bottom:0"></div><div id="flare"></div><div id="meter" hidden></div><section id="scrim"></section><section id="copy"></section><div id="fade"></div><section id="air" hidden></section>',
  )
  const copy = document.getElementById('copy'),
    shade = document.getElementById('scrim'),
    veil = document.getElementById('fade')
  const clamp = (x) => Math.min(1, Math.max(x, 0))
  // Keep the first shot continuous, including the handoff to Teo.
  let last = -Infinity
  const districts = document.createElement('div')
  districts.id = 'districts'
  document.body.append(districts)
  const markers = [
    ['WAL', 178, 12, 28, 3],
    ['MAINTENANCE', -168, 13, 22, 6],
    ['BUFFER POOL', -4, 13, -4, 10],
    ['BACKEND ROW', -6, 10, -138, 16],
  ].map(([label, x, y, z, at]) => {
    const tag = document.createElement('span')
    tag.textContent = label
    districts.append(tag)
    return { tag, x, y, z, at }
  })
  const air = document.getElementById('air')
  const teo = city.staff.actors.findIndex((a) => a.id === 7 && !a.dx && !a.dz)
  if (teo < 0) throw Error('No signal runner')
  console.log('Teo', city.staff.actors[teo].body.position.toArray().join(','))
  let crossing, late, cutover, returnFlight
  function performanceAt(frame) {
    const clip = voices.find((v) => frame >= v.at && frame < v.end)
    air.hidden = !clip
    city.staff.talk(-1)
    if (!clip) return
    const offset = frame - clip.at
    const power = clip.levels[offset] ?? 0
    if (clip.name === 'TEO' && frame < c.alarm) city.staff.talk(teo)
    if (clip.name === 'MARA' && frame < c.convert) city.staff.talk(0)
    city.staff.speaking(power)
    const caption = clip.lines.filter(([at]) => frame >= at).at(-1)[1]
    const wave = Array.from(
      { length: 13 },
      (_, i) => '<i style="height:' + Math.round(4 + 27 * (clip.levels[offset + i - 6] ?? 0)) + 'px"></i>',
    ).join('')
    air.innerHTML = '<b>' + clip.name + '</b><span>' + wave + '</span>' + caption
    air.style.opacity = clamp(Math.min(frame - clip.at + 1, clip.end - frame) / 3)
  }
  window.shot = (frame, sample = 0) => {
    const t = frame / 24
    performanceAt(frame)
    let caption = '',
      opacity = 0,
      fade = 0
    const title = (start, stop, label, big, tail = '') => {
      opacity = clamp(Math.min((t - start) * 4, (stop - t) * 4))
      caption = '<small>' + label + '</small><div>' + big + '</div>' + (tail ? '<p>' + tail + '</p>' : '')
      copy.style.transform = 'translateY(' + 18 * (1 - opacity) + 'px)'
    }
    const view = (x, y, z, yaw, pitch, fov, roll = 0, time = t) => {
      if (document.body.dataset.mode !== 'film') setMode('film')
      cameraPose(x, y, z, yaw, pitch, fov, roll)
      const target = frame >= c.storage && frame < c.graveyard ? 7 : frame < c.alarm ? 4 : 0
      if (frame < c.alarm) city.render(time - c.island / 24, shift.count, target, frame < c.home)
      else city.render(time, shift.count, target)
    }
    const look = (x, y, z, a, b, c, fov = 60, bank = 0) =>
      view(x, y, z, Math.atan2(x - a, z - c), Math.atan2(b - y, Math.hypot(x - a, z - c)), fov, bank)
    const hit = (op, n) => {
      const b = Array.from(document.querySelectorAll('[data-op="' + op + '"]')).find(
        (b) => n === undefined || +b.dataset.n === n,
      )
      if (!b || b.disabled) throw Error('Unavailable ' + op + ' ' + frame)
      b.click()
    }
    const go = (name) => frame >= c[name] && last * 24 < c[name] - 0.01
    const span = (a, b) => clamp((frame - c[a]) / (c[b] - c[a]))
    const screen = (x, y, z, aim, until) => {
      look(x, y, z, ...aim, 46)
      lens('screen' + until, t, 5, 0.005, true)
    }
    const glow = (n) => (frame < c[n] ? 0 : Math.exp(-(frame - c[n]) * 0.36))
    const blast = Math.max(
      ...[
        'alarm',
        'run',
        'ladder',
        'relay',
        'convert',
        'subscriber',
        'storage',
        'hard',
        'long',
        'fence',
        'sync',
        'switch',
        'sky',
        'seal',
        'title',
      ].map(glow),
    )
    const emergency = frame >= c.alarm && frame < c.run
    const style = document.getElementById('flare').style
    style.opacity =
      0.65 * blast + (emergency ? 0.23 + 0.17 * Math.cos(((frame - c.alarm) * Math.PI) / 6) : 0)
    style.background = emergency
      ? 'radial-gradient(ellipse at center,transparent 20%,#ff2306 98%)'
      : 'linear-gradient(' + (106 + blast * 7) + 'deg,transparent,#9cebff75,#fff,#ffd68c3a,transparent)'
    const progress = document.getElementById('meter')
    progress.hidden = frame < c.hold || frame >= c.sky
    if (!progress.hidden) {
      const n = cutover.queued
      progress.innerHTML =
        (frame >= c.switch ? 'GREEN ONLINE' : n.toLocaleString('en-US') + ' ORDERS HELD') +
        '<div style="width:' +
        (frame >= c.switch ? 100 : (100 * n) / cutover.slots) +
        '%"></div>'
    }
    const side = (frame >= c.convert && frame < c.sky) || (frame >= c.hard && frame < c.graveyard)
    copy.className =
      frame >= c.title ? 'end' : side ? 'side' : frame >= c.radio && frame < c.convert ? 'right' : ''
    const memorial = frame >= c.marker && frame < c.title
    shade.classList.toggle('memorial', memorial)
    if (memorial) copy.className = 'memorial'
    if (go('teo')) aerial.release()
    districts.hidden = frame < c.home || frame >= c.dive
    if (frame < c.teo) {
      const pose = aerial.approach(frame, t - c.island / 24)
      view(...pose)
      const [x, y, z] = pose
      const focus = frame < c.home ? Math.hypot(x + 5, y + 6, z + 45) : Math.hypot(x - 2, y - 1.48, z + 149)
      lens('arrival', t, focus, 0.00009 + 0.00991 * clamp((frame - 34) / 26) ** 2, true, sample)
      if (frame < c.home) {
        copy.className = 'chart'
        title(c.island / 24 - 0.25, c.island / 24 + 1.86, 'NIGHT SHIFT', 'PG<em>SIMCITY</em>')
      }
      if (!districts.hidden)
        for (const { tag, x, y, z, at } of markers) {
          const [left, top] = aerial.project(x, y, z)
          tag.style.left = left + '%'
          tag.style.top = top + '%'
          tag.style.opacity = clamp(Math.min(frame - c.home - at, c.dive - frame) / 6)
        }
    } else if (frame < c.alarm) {
      const u = span('teo', 'alarm')
      const a = city.staff.actors[teo]
      const x = a.x - 0.12 - 0.61 * u,
        z = a.z - 2.58 + 0.58 * u
      look(x, 1.4 + 0.2 * u, z, a.x - 0.58, 1.48, a.z, 36 - 4 * u, 0.018 - 0.03 * u)
      lens('arrival', t, Math.hypot(x - a.x, z - a.z), 0.01, true)
      copy.className = 'right'
      title(2.54, 5.99, 'TEO   /   SIGNAL RUNNER', '<em>CREW</em><br>RADIO.')
    } else if (frame < c.run) {
      const u = span('alarm', 'run')
      if (go('alarm')) {
        city.staff.talk(-1)
        for (let i = 0; i < 130; i++) {
          city.sim.update(1 / 15)
          city.flights.update(1 / 15, city.sim.state)
        }
      }
      const pod = city.flights.locations
        .slice(0, city.flights.count)
        .find((p) => p.pid === 21561 && p.label === 'Lock wait')
      if (!pod) throw Error('Missing lock wait at ' + t)
      const x = -18.1 - u * 3,
        z = -142.35 - u * 0.92,
        y = 4.2 + 0.76 * u
      look(x, y, z, -21.39 - 0.45 * u, 4.58, -138.88, 38, -0.06 + 0.09 * u)
      lens('wait', t, Math.hypot(x - pod.pos.x, z - pod.pos.z), 0.01, true)
      title(
        6,
        8.5,
        'PID 21561   /   BACKEND ROW',
        '<em>LOCK</em> WAIT.',
        '<code>SELECT pg_blocking_pids(21561);</code>',
      )
    } else if (frame < c.ladder) {
      if (last < 8.5) {
        window.studio.study(0)
        play()
        fire('KeyW')
        fire('ShiftLeft')
      }
      walk(Math.max(0, Math.min(t, 9.99) - Math.max(8.5, last)))
      player.pitch = 0.13 - 0.185 * span('run', 'ladder')
      at(t)
      lens('sprint', t, Math.max(3, Math.abs(player.z + 149)), 0.004, true)
    } else if (frame < c.radio) {
      if (last < 10.5) {
        fire('KeyW', 'keyup')
        fire('ShiftLeft', 'keyup')
        Object.assign(player, { x: -8.84, z: -146.35, pitch: 0, yaw: Math.PI, floor: 0 })
        fire('KeyC')
        if (!window.studio.climb.moving) throw Error('Ladder unavailable')
      }
      walk(Math.max(0, Math.min(t, 13) - Math.max(10.5, last)))
      const u = span('ladder', 'summit'),
        turn = clamp((u - 0.58) * 2.5)
      if (frame >= c.summit) {
        if (last < 13) fire('KeyW')
        player.yaw = -Math.PI / 2
        walk(Math.max(0, Math.min(t, 14.46) - Math.max(13, last)))
      }
      player.yaw = Math.PI + (turn * turn * (3 - 2 * turn) * Math.PI) / 2
      player.pitch = 0.79 - 0.96 * turn
      at(t)
      lens('climb', t, 0.92 + turn * 6, 0.0035, true)
    } else if (frame < c.convert) {
      const u = span('radio', 'convert')
      if (go('radio')) {
        fire('KeyW', 'keyup')
        window.studio.climb.reset()
      }
      look(
        -0.98 - u * 0.58,
        1.45 + 0.16 * u,
        -169.66 + 0.89 * u,
        -2.74 + u * 0.18,
        1.59,
        -167.35,
        34 - 2 * u,
        0.023 * (1 - u),
      )
      lens('mara', t, Math.hypot(2.31 - 0.89 * u, 1.08 - 0.58 * u), 0.013, true)
      title(
        15,
        18.5,
        'MARA   /   DISPATCH',
        '<em>50 TiB.</em><br>ONE NIGHT.',
        '<code>Keep ticket sales online.</code>',
      )
    } else if (frame < c.fence) {
      if (go('convert')) {
        screen(0.14, 1.45, -152.22, [0, 1.56, -149], 1)
        crossing = window.studio.study(0)
        terminal()
      }
      if (go('choose')) hit('select', 0)
      if (go('freezeDDL')) hit('toggle', 0)
      if (go('preflight')) hit('preflight')
      if (go('subscriber')) hit('convert', 18)
      if (go('binaries')) hit('toggle', 1)
      if (go('origin')) hit('toggle', 2)
      title(
        18.5,
        23,
        'PG19 STUDY   /   THE CROSSING',
        'POSTGRES<br><em>18 → 19</em>',
        frame < c.subscriber
          ? 'Physical → logical on 18<code>pg_createsubscriber</code>'
          : 'Upgrade the subscriber<code>pg_upgrade</code>',
      )
    } else if (frame < c.sky) {
      if (go('fence')) {
        for (const [op, n] of [['upgrade'], ['rate', 360], ['apply'], ['queue', 32]]) {
          if (!crossing.act(op, n)) throw Error('Failed ' + op)
        }
        cutover = {
          fence: crossing.study.fence,
          queued: crossing.study.queued,
          slots: crossing.study.buffer,
          next: crossing.study.copiedId + 1,
          high: crossing.study.oldId,
        }
        if (!Number.isFinite(cutover.queued) || cutover.queued <= 0) throw Error('Invalid queue')
        terminal()
      }
      if (go('hold')) hit('fence')
      if (go('sync')) hit('sync')
      if (go('switch')) {
        if (!crossing.study.sync) throw Error('Missing sequence transfer')
        hit('route')
        if (!crossing.recovered) throw Error('Unverified switch')
      }
      if (frame >= c.hold && frame < c.switch && (crossing.study.step !== 2 || cutover.next > cutover.high))
        throw Error('Stale sequence fixture changed')
      title(
        23,
        27,
        'CUTOVER   /   ' + cutover.fence + ' ms WRITE PAUSE',
        frame < c.sync ? 'ROWS ARRIVED.<br><em>STALE SEQUENCE.</em>' : '<em>SEQUENCE</em><br>ALIGNED.',
        frame < c.sync
          ? 'Green would reuse an ID.<code>next ID &nbsp; ' +
              cutover.next.toLocaleString('en-US') +
              '<br>last ID &nbsp; ' +
              cutover.high.toLocaleString('en-US') +
              '</code>'
          : 'Copy state under the write fence.<code>next ID &nbsp; ' +
              (cutover.high + 1).toLocaleString('en-US') +
              '</code>',
      )
    } else if (frame < c.storage) {
      const u = span('sky', 'storage')
      if (go('sky')) returnFlight = window.studio.aerial()
      returnFlight.flyby(t)
      look(181 - u * 38, 143 - u * 17, 217 - u * 19, 2, 8, -26, 50 + 3 * u, 0.066 - 0.096 * u)
      lens('island', t, 285, 0.0007, true)
      title(
        27,
        30.5,
        'GREEN   /   POSTGRESQL 19',
        '<em>0</em> ORDERS LOST.',
        '<code>First new ID &nbsp; ' + (cutover.high + 1).toLocaleString('en-US') + '</code>',
      )
      fade = clamp((t - 30.16) * 3)
    } else if (frame < c.hard) {
      const u = span('storage', 'hard')
      if (go('storage')) {
        returnFlight.release()
        late = window.studio.study(4, 42, 'hard')
      }
      const x = 27.7 + u * 1.55,
        z = -44.8 + u * 2.2
      look(x, -50.68 + 0.55 * u, z, 31.3, -49.92, -38, 47 - 4 * u, -0.025 + 0.045 * u)
      lens('storage', t, Math.hypot(30 - x, -38 - z), 0.007, true)
      title(
        30.5,
        34,
        'DATA DIRECTORY   /   −52 m',
        '<em>THE LAST</em> SWAP.',
        '<code>REPACK (CONCURRENTLY) sales_dec;</code>',
      )
      fade = clamp(1 - (t - 30.5) * 5)
    } else if (frame < c.graveyard) {
      if (go('hard')) {
        for (const [op, n] of [['select', 2], ['toggle', 0], ['toggle', 1], ['build']])
          if (!late.act(op, n)) throw Error('Failed storage ' + op)
        terminal()
      }
      if (go('short') || go('long'))
        [...document.querySelectorAll('[data-preview]')]
          .find((b) => b.textContent.includes(frame >= c.long ? '= 90 s' : '= 200 ms'))
          .click()
      window.studio.tickClock(Math.max(0, t - Math.max(last, 34)))
      title(
        34,
        c.graveyard / 24,
        'HARD   /   REPACK (CONCURRENTLY)',
        'ONE READER.<br><em>60 SECONDS.</em>',
        'ACCESS EXCLUSIVE waits.<code>lock_timeout = ' +
          (frame < c.long
            ? '200 ms<br>20 min of work lost.'
            : '90 s<br>' +
              window.studio.swapPreview().delayed.toLocaleString('en-US') +
              ' queries delayed.') +
          '</code>',
      )
      fade = clamp((t - 37.12) * 2.8)
    } else if (frame < c.marker) {
      // True camera move down the centre aisle. Pitch away from the
      // lettering before passing below the arch. Keep the fence outside
      // the near plane, even at the widest point of the lens.
      const smooth = (u) => u * u * (3 - 2 * u)
      const approach = span('graveyard', 'aisle')
      const rush = span('aisle', 'marker')
      const u = smooth(rush)
      const gate = city.gfx.scene.getObjectByName('night.patchGarden').position
      const x = gate.x + 2.2 * (1 - approach) ** 2 - 0.68 * u
      const z = gate.z + 9.1 - 3.2 * approach - 1.82 * rush - 15.48 * u
      const y = 1.03 + 0.52 * smooth(approach) + 0.54 * u
      const pitch = 0.185 + 0.084 * smooth(approach) - 0.345 * smooth(clamp((frame - c.aisle + 4) / 21))
      const yaw = Math.atan2(x - gate.x, Math.max(5.9, z - gate.z)) + 0.39 * rush ** 3
      const book = city.garden.register
      // Use the game's actual reward lights without saving a checkpoint.
      book.marks = frame < c.arch ? 0 : frame < c.arch + 6 ? 3 : 15
      book.secrets = 0
      view(
        x,
        y,
        z,
        yaw,
        pitch,
        55 - approach * 3 + 13 * u,
        -0.025 * (1 - approach) + 0.048 * Math.sin(Math.PI * rush),
      )
      lens('graveyard', t, Math.max(5.4, z - gate.z), 0.004, true, sample)
      fade = clamp(1 - (frame - c.graveyard) / 7)
    } else if (frame < c.title) {
      // Match the turn onto marker five. Its seal lights on the bell.
      const u = span('marker', 'title'),
        gate = city.gfx.scene.getObjectByName('night.patchGarden').position
      const x = gate.x - 2.32 - 1.19 * u,
        z = gate.z - 12.15 - 0.3 * u
      city.garden.register.marks = frame < c.seal ? 15 : 31
      look(
        x,
        1.13 + 0.32 * u,
        z,
        gate.x - 2.66 - 0.29 * u,
        1.36,
        gate.z - 16,
        51 - 6 * u,
        -0.025 + 0.033 * u,
      )
      lens('graph', t, Math.hypot(gate.x - 4 - x, gate.z - 15.58 - z), 0.007, true, sample)
      title(c.marker / 24, c.title / 24, 'PG19   /   PATCH GRAVEYARD', 'WHICH ONES<br><em>SURVIVED?</em>')
      fade = clamp((frame - c.title + 7) / 7)
    } else {
      const u = span('title', 'out')
      look(1.2 + u * 1.1, 1.22, -176 + u * 3, -12, 6.8, -145, 57)
      lens('end', t, 21, 0.002, true)
      title(
        c.title / 24,
        c.out / 24,
        'PGSimCity',
        'NIGHT<br><em>SHIFT</em>',
        '4 missions  /  16 incidents  /  3 difficulties<br><br><em>nikolays.github.io/PGSimCity-NightShift/</em>',
      )
      fade = Math.max(clamp(1 - (t - c.title / 24) * 4), clamp((t - c.out / 24 + 1.15) / 0.62))
    }
    if (side) {
      const panel = document.getElementById('panel')
      panel.style.zoom = '1.2'
      const scale = Math.min(1.2, (frame < c.sky ? 730 : 842) / panel.offsetHeight)
      panel.style.zoom = String(scale)
      panel.scrollTop = 0
      panel.style.top = frame < c.sky ? '46%' : '50%'
    }
    if (copy.innerHTML !== caption) copy.innerHTML = caption

    copy.style.opacity = opacity
    shade.style.opacity =
      frame < c.home ? 0.5 * opacity : side ? 0 : opacity * (frame >= c.marker ? 1 : 0.76)
    veil.style.opacity = fade
    last = t
  }
}
export async function runSequence({ send, output, logs }) {
  const ev = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails)
      throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  for (let i = 0; i < 60 && !(await ev('!!window.studio')); i++)
    await new Promise((r) => setTimeout(r, 250))
  if (output.includes('feature/')) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1.5,
      mobile: false,
    })
    await ev('studio.city.gfx.resize()')
  }
  const cues = JSON.parse(readFileSync(new URL('./cues.json', import.meta.url), 'utf8'))
  const voices = [
    [
      'TEO',
      'crew-7-0',
      cues.teo,
      197,
      [
        [60, 'Blue lights carry questions.'],
        [104, 'Green lights bring the answers back.'],
        [144, 'Red means I’m working late.'],
      ],
    ],
    [
      'MARA',
      'pg19-0-dispatch',
      cues.radio,
      548,
      [
        [360, 'Fifty tebibytes.'],
        [395, 'No time for another copy.'],
        [438, 'Use pg_createsubscriber on the spare.'],
        [505, 'Keep Blue taking orders.'],
      ],
    ],
    [
      'UMA',
      'case-pg19-0-solved',
      cues.uma,
      724,
      [
        [649, 'Green took the first sale.'],
        [690, 'The number checks out.'],
      ],
    ],
    [
      'TEO',
      'report-pg19-9-7',
      cues.warning,
      814,
      [
        [735, 'Watch the swap.'],
        [760, 'That’s where the long report catches up with us.'],
      ],
    ],
    [
      'TEO',
      'ghost-7',
      cues.contest,
      cues.aisle,
      [[cues.contest, 'Six entries in the Scary Patch Contest.']],
    ],
  ].map(([name, key, at, end, lines]) => {
    const data = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      fileURLToPath(new URL('../public/voices/' + key + '.mp3', import.meta.url)),
      '-ar',
      '24000',
      '-f',
      's16le',
      'pipe:1',
    ])
    const levels = []
    for (let i = 0; i < data.length; i += 2000) {
      let power = 0
      for (let j = i; j < Math.min(data.length, i + 2000); j += 2)
        power += (data.readInt16LE(j) / 32768) ** 2
      levels.push(Math.min(1, Math.sqrt(power / 1000) * 5.6))
    }
    return { name, at, end, lines, levels }
  })
  await ev('(' + setup.toString() + ')(' + JSON.stringify(cues) + ',' + JSON.stringify(voices) + ')')
  const check = output.includes('proof')
  const frames = check
    ? [
        -144, -125, -110, -100, -88, -72, -60, -51, -42, -30, -23, -18, -12, -6, 0, 4, 8, 12, 15, 18, 21,
        24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57, 59, 60, 61, 82, 112, 141, 144, 162, 200, 210, 235,
        251, 252, 289, 312, 334, 348, 359, 363, 400, 439, 445, 459, 465, 480, 503, 512, 544, 553, 576, 602,
        640, 678, 705, 739, 763, 793, 815, 818, 845, 880, 906, 913, 930, 948, 957, 962, 967, 971, 974, 977,
        981, 986, 990, 993, 994, 998, 1002, 1013, 1022, 1025, 1034, 1041, 1047, 1076, 1122,
      ]
    : Array.from({ length: cues.out - cues.island }, (_, i) => i + cues.island)
  for (const i of frames) {
    const samples = check
      ? 1
      : i >= cues.aisle && i < cues.marker
        ? 5
        : i >= -108 && i < cues.teo
          ? i >= -10 && i < 52
            ? 6
            : 3
          : 1
    // Half-frame shutter on the descent and the glide through the arch. The last sample owns the captions.
    await ev(
      samples === 1
        ? 'window.shot(' + i + ')'
        : 'for(let j=1;j<=' +
            samples +
            ';j++) window.shot(' +
            i +
            '+(j-' +
            samples +
            ')*.5/' +
            samples +
            ',j)',
    )
    {
      const problem = await ev(`(()=>{
        const copy=document.getElementById('copy'), panel=document.getElementById('panel')
        const b=panel.getBoundingClientRect()
        if(/Infinity|NaN|undefined/.test(copy.innerText+document.getElementById('meter').innerText))return 'Invalid metric'
        if(/Álvaro|Antonín|Nikolay’s proposed/.test(document.body.innerText))return 'Crew memo should stay in the game'
        if(document.body.dataset.mode==='terminal'&&(b.top<62||b.bottom>1016||b.right>copy.getBoundingClientRect().left))return 'Panel outside margins '+JSON.stringify(b)
      })()`)
      if (problem) throw Error(problem + ' at ' + i)
    }
    const pic = await send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 95,
      optimizeForSpeed: true,
    })
    writeFileSync(
      dirname(output) + '/' + String(i - cues.island).padStart(4, '0') + '.jpg',
      Buffer.from(pic.data, 'base64'),
    )
    if ((i - cues.island) % 96 === 0) console.log(i - cues.island + '/' + (cues.out - cues.island))
  }
  if (logs.some((l) => l.startsWith('[EXCEPTION]') || l.startsWith('[error]'))) throw Error(logs.join('\n'))
}
