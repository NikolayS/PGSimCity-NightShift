// A deterministic 24 fps sequence for the local development build, using the PGSimCity capture driver.
import { writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
function setup() {
  const { cameraPose, player, shift, city, setMode, play, at, terminal, choose } = window.studio
  // Sampling at 24 fps is a creative choice. Keep adaptive resolution out of offline capture.
  city.gfx.setQuality('ultra')
  const draw = city.gfx.render
  city.gfx.render = (dt) => draw(dt, 1 / 60)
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
    #panel{zoom:1.21} #panel .option.hot{border-color:var(--amber);background:#514023}
    #task,#clock,body[data-mode=play] header{top:9vh}#map,#keys{bottom:10vh}
    #brief{display:none}
    #hud{font-size:24px}#task,#keys,#clock,#meters,#use{zoom:1.3}
    #world{will-change:transform}
    #copy.end{bottom:25vh}
    #copy.end div{font-size:209px;line-height:.81;margin-left:15px}
    #copy.end small{margin-bottom:35px;color:white;font-size:32px}
  `
  document.head.append(style)
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div class="stripe" style="top:0"></div><div class="stripe" style="bottom:0"></div><section id="scrim"></section><section id="copy"></section><div id="fade"></div>',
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
    if (t < 4) {
      const u = t / 4
      look(1.2 - u * 2.6, 1.29 + 0.58 * u, -178 + u * 9, -9 + u * 3, 6.2, -149, 61, 0.012 * (1 - u))
      title(0.35, 3.93, 'PGSIMCITY   /   00:00', 'MIDNIGHT.<br><em>YOU’RE ON CALL.</em>')
      fade = Math.max(0, 1 - t * 1.9)
    } else if (t < 7) {
      const u = (t - 4) / 3
      look(73 - u * 34, 58 - u * 16, -72 - u * 16, -4, 18, -132, 60, -0.033)
      title(4.05, 6.96, 'DISPATCH   /   BACKEND ROW', 'CHECKOUT<br><em>JUST FROZE.</em>')
    } else if (t < 11) {
      if (last < 7) play()
      const u = (t - 7) / 4
      Object.assign(player, {
        x: 0,
        z: -172 + 20.4 * u,
        yaw: Math.PI,
        pitch: 0.165 - u * 0.213,
        stride: t * 11,
      })
      shift.seconds = t - 7
      at(t)
    } else if (t < 13.25) {
      if (last < 11) {
        Object.assign(player, { x: 0, z: -151.6, yaw: Math.PI, pitch: -0.048 })
        at(t)
        terminal()
      }
      if (t > 12.45) document.querySelectorAll('.option')[1].classList.add('hot')
    } else if (t < 15.5) {
      if (last < 13.25) choose(1)
      const u = (t - 13.25) / 2.25
      Object.assign(player, {
        x: -81 - u * 28.3,
        z: -141.7,
        yaw: Math.PI / 2 + 0.11 + 0.38 * u ** 6,
        pitch: 0.07 - 0.12 * u,
        stride: t * 14,
        floor: 0.6,
      })
      shift.seconds = t - 2
      at(t)
    } else if (t < 17.85) {
      if (last < 15.5) {
        Object.assign(player, { x: -109.6, z: -141.5, yaw: 2.1, pitch: -0.085 })
        at(t)
        terminal()
      }
      if (t > 16 && t < 16.78) document.querySelectorAll('.option')[2].classList.add('hot')
      if (t >= 16.78 && last < 16.78) choose(2)
    } else if (t < 20) {
      const u = (t - 17.85) / 2.15
      if (last < 17.85) shift.advance()
      look(-158 + u * 7, 10 + u * 13, -35 + u * 13, -195, 9, 0, 65, 0.023)
      title(17.85, 19.94, 'MAINTENANCE   /   VACUUM', 'RELEASE THE<br><em>OLD SNAPSHOT.</em>')
    } else if (t < 22.3) {
      if (last < 20) {
        shift.observe()
        shift.respond(0)
        shift.respond(1)
        shift.advance()
        Object.assign(player, { x: 6, z: -109, yaw: -1, pitch: -0.055, floor: 0 })
        play()
        at(t)
        terminal()
        choose(2)
        document.querySelectorAll('[data-budget]')[1].click()
      }
      if (t > 21.12 && last <= 21.12) document.querySelectorAll('[data-budget]')[2].click()
    } else if (t < 24.5) {
      const u = (t - 22.3) / 2.2
      if (last < 22.3) {
        shift.respond(0)
        shift.advance()
      }
      look(169 + u * 11, 28 - u * 10, -82 + u * 25, 213, 8, -35, 63, -0.026)
      title(22.3, 24.47, 'ARCHIVE   /   RETRY FAILED', 'SAVE THE <em>WAL.</em>')
    } else if (t < 26) {
      const u = (t - 24.5) / 1.5
      if (last < 24.5) {
        shift.respond(1)
        shift.respond(2)
        shift.advance()
      }
      look(-77 - u * 27, 21 - u * 7, 165 + u * 7, -112, 11, 231, 66, 0.026)
    } else if (t < 28) {
      const u = (t - 26) / 2
      look(152 - u * 46, 124 - u * 38, 213 - u * 70, 0, 2, -21, 58, 0.013)
      fade = clamp((t - 27.62) * 2.68)
    } else {
      const u = (t - 28) / 5
      look(1.5 + 1.25 * u, 1.61, -176 + 5 * u, -11, 6.8, -145, 61)
      title(
        28,
        33.5,
        'PGSimCity',
        'NIGHT<br><em>SHIFT</em>',
        'Five incidents. One DBA on call.<br><br>nikolays.github.io/PGSimCity-NightShift/',
      )
      fade = Math.max(clamp(1 - (t - 28) * 3), clamp((t - 32.23) / 0.72))
    }
    if (copy.innerHTML !== caption) copy.innerHTML = caption
    copy.className = t >= 28 ? 'end' : ''
    copy.style.opacity = opacity
    shade.style.opacity = opacity * (t >= 28 ? 1 : 0.82)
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
  await ev('(' + setup.toString() + ')()')
  const check = output.includes('proof')
  const frames = check
    ? [55, 130, 190, 247, 264, 306, 351, 384, 411, 448, 513, 551, 610, 639, 712]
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
