// A deterministic 24 fps sequence for the local development build, using the PGSimCity capture driver.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
function setup(c) {
  const { cameraPose, player, shift, city, setMode, play, at, terminal } = window.studio
  // Sampling at 24 fps is a creative choice. Keep adaptive resolution out of offline capture.
  city.gfx.setQuality('ultra')
  const draw = city.gfx.render
  city.gfx.render = (dt) => draw(dt, 1 / 60)
  const lens = window.studio.lens()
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
  `
  document.head.append(style)
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div class="stripe" style="top:0"></div><div class="stripe" style="bottom:0"></div><div id="flare"></div><div id="meter" hidden></div><section id="scrim"></section><section id="copy"></section><div id="fade"></div>',
  )
  const copy = document.getElementById('copy'),
    shade = document.getElementById('scrim'),
    veil = document.getElementById('fade')
  const clamp = (x) => Math.min(1, Math.max(x, 0))
  let last = -1
  window.shot = (frame) => {
    const t = frame / 24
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
      city.render(time, shift.count)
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
        'surgery',
        'freeze',
        'archive',
        'fence',
        'sync',
        'switch',
        'sky',
        'title',
      ].map(glow),
    )
    const emergency = frame >= c.alarm && frame < c.run
    const style = document.getElementById('flare').style
    style.opacity = 0.65 * blast + (emergency ? 0.23 + 0.17 * Math.cos(((frame - c.alarm) * Math.PI) / 6) : 0)
    style.background = emergency
      ? 'radial-gradient(ellipse at center,transparent 20%,#ff2306 98%)'
      : 'linear-gradient(' + (106 + blast * 7) + 'deg,transparent,#9cebff75,#fff,#ffd68c3a,transparent)'
    const progress = document.getElementById('meter')
    progress.hidden = frame < c.fence || frame >= c.sky
    if (!progress.hidden) {
      const n = Math.min(8775, Math.floor(8775 * span('hold', 'switch')))
      progress.innerHTML =
        (frame >= c.switch ? 'GREEN ONLINE' : n.toLocaleString('en-US') + ' QUEUED') +
        '<div style="width:' +
        (100 * n) / 8775 +
        '%"></div>'
    }
    copy.className = frame >= c.title ? 'end' : frame >= c.radio && frame < c.alarm ? 'right' : ''
    if (frame < c.radio) {
      const u = span('street', 'radio')
      look(
        1.2 - u * 2.8,
        0.46 + 0.52 * u,
        -175 + u * 5,
        -10 + u * 3,
        4.9,
        -145,
        56 - 6 * u,
        -0.022 + 0.02 * u,
      )
      lens('street', t, 17 + u * 5, 0.003, true)
      title(0.22, 3, 'PGSIMCITY   /   00:00', '<em>50 TiB.</em><br>ONE NIGHT.')
      fade = clamp(1 - t * 2.9)
    } else if (frame < c.alarm) {
      const u = span('radio', 'alarm')
      city.staff.talk(0)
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
      title(3, 6, 'MARA   /   DISPATCH', 'KEEP THE<br><em>TRAINS MOVING.</em>')
    } else if (frame < c.run) {
      const u = span('alarm', 'run')
      if (last < 6) {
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
      title(6, 8.49, 'BACKEND ROW   /   LOCK WAIT', '<em>45,000</em><br>ORDERS / SEC.')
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
    } else if (frame < c.convert) {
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
    } else if (frame < c.yard) {
      if (last < 15) {
        fire('KeyW', 'keyup')
        window.studio.climb.reset()
        screen(0.14, 1.45, -152.22, [0, 1.56, -149], 1)
        terminal()
      }
      if (go('choose')) hit('select', 0)
      if (go('freezeDDL')) hit('toggle', 0)
      if (go('subscriber')) hit('convert', 18)
    } else if (frame < c.surgery) {
      const u = span('yard', 'surgery')
      look(-170.6 - u * 2, 1.95 + u * 0.46, -8.2 - u * 1.1, -174.95, 2.07, -5, 34, -0.03 * u)
      lens('yard', t, Math.hypot(5.4 - u * 2, 3.2 + u * 1.1), 0.009, true)
      title(17.5, 19, 'MAINTENANCE   /   02:14', '<em>DATA</em> CORRUPTION.')
    } else if (frame < c.archive) {
      if (last < 19) {
        window.studio.lab(2)
        terminal()
      }
      if (go('inspect')) hit('slot', 3)
      if (go('freeze')) hit('freeze')
    } else if (frame < c.fence) {
      const u = span('archive', 'fence')
      look(205 + u * 2, 1.32 + u * 0.7, -37.5 - u, 211, 2.3, -33, 39, 0.04 - 0.05 * u)
      lens('archive', t, Math.hypot(5 - 2 * u, 4.5 + u), 0.006, true)
      title(21.5, 23, 'BLUE   /   POSTGRESQL 18', '<em>ONE</em> SWITCH.')
    } else if (frame < c.sky) {
      if (last < 23) {
        const r = window.studio.study(0)
        for (const [op, n] of [
          ['select', 0],
          ['toggle', 0],
          ['convert', 18],
          ['toggle', 1],
          ['toggle', 2],
          ['upgrade'],
          ['rate', 360],
          ['apply'],
          ['queue', 15000],
        ])
          if (!r.act(op, n)) throw Error('Failed drill ' + op)
        terminal()
      }
      if (go('hold')) hit('fence')
      if (go('sync')) hit('sync')
      if (go('switch')) hit('route')
    } else if (frame < c.title) {
      const u = span('sky', 'title')
      look(181 - u * 31, 143 - u * 14, 217 - u * 13, 2, 8, -26, 50 + 4 * u, 0.066 - 0.09 * u)
      lens('island', t, 285, 0.0007, true)
      title(27, 29, 'GREEN   /   POSTGRESQL 19', '<em>0</em> DROPPED.')
      fade = clamp((t - 28.77) * 4.3)
    } else {
      const u = span('title', 'out')
      look(1.2 + u * 1.1, 1.22, -176 + u * 3, -12, 6.8, -145, 57)
      lens('end', t, 21, 0.002, true)
      title(
        29,
        33.5,
        'PGSimCity',
        'NIGHT<br><em>SHIFT</em>',
        'Learn PostgreSQL 19 on call.<br><br>nikolays.github.io/PGSimCity-NightShift/',
      )
      fade = Math.max(clamp(1 - (t - 29) * 4), clamp((t - 32.44) / 0.55))
    }
    if (copy.innerHTML !== caption) copy.innerHTML = caption

    copy.style.opacity = opacity
    shade.style.opacity = opacity * (t >= 29 ? 1 : 0.82)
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
  for (let i = 0; i < 60 && !(await ev('!!window.studio')); i++) await new Promise((r) => setTimeout(r, 250))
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
  await ev('(' + setup.toString() + ')(' + JSON.stringify(cues) + ')')
  const check = output.includes('proof')
  const frames = check
    ? [
        24, 71, 77, 138, 144, 184, 205, 226, 251, 252, 280, 297, 312, 330, 348, 359, 363, 389, 412, 438, 477,
        498, 531, 556, 588, 608, 642, 668, 702, 738,
      ]
    : Array.from({ length: 792 }, (_, i) => i)
  for (const i of frames) {
    await ev('window.shot(' + i + ')')
    const pic = await send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 95,
      optimizeForSpeed: true,
    })
    writeFileSync(
      dirname(output) + '/' + String(i).padStart(4, '0') + '.jpg',
      Buffer.from(pic.data, 'base64'),
    )
    if (i % 96 === 0) console.log(i + '/792')
  }
  if (logs.some((l) => l.startsWith('[EXCEPTION]') || l.startsWith('[error]'))) throw Error(logs.join('\n'))
}
