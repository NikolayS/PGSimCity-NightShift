// A deterministic 24 fps sequence for the local development build, using the PGSimCity capture driver.
import { writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
function setup() {
  const { cameraPose, player, shift, city, setMode, play, at, terminal, choose } = window.studio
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
    #panel{zoom:1.31} #panel .option.hot{border-color:var(--amber);background:#514023}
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
  const ease = (x) => x * x * (3 - 2 * x)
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
    if (t < 4) {
      const u = t / 4
      view(
        -2 + u * 1.75,
        11 - 7.93 * ease(u),
        42 - u * 8,
        0.018 - u * 0.11,
        -0.15 + u * 0.22,
        52 + u * 6,
        0.016 * (1 - u),
        t + 0.3,
      )
      title(0.36, 3.94, 'PGSIMCITY   /   00:00', 'MIDNIGHT.<br><em>YOU’RE ON CALL.</em>')
      fade = Math.max(0, 1 - t * 1.9)
    } else if (t < 7) {
      const u = (t - 4) / 3
      view(-2.25 + u * 1.3, 0.47 + u * 0.42, 33.7 - u * 7.3, -0.014 - u * 0.169, 0.124, 63, -0.032)
      title(4.05, 6.95, 'DISPATCH   /   18 WAITING', 'CHECKOUT<br><em>JUST FROZE.</em>')
    } else if (t < 11) {
      if (last < 7) play()
      const u = (t - 7) / 4
      Object.assign(player, {
        x: 6.04 * ease(clamp((u - 0.38) * 1.62)),
        z: 38 - u * 22.33,
        yaw: -0.12 - 1.51 * Math.pow(u, 3),
        pitch: 0.06 - 0.155 * u,
        stride: t * 15,
      })
      shift.seconds = t - 7
      at(t)
    } else if (t < 17) {
      if (last < 11) {
        Object.assign(player, { x: 6.04, z: 15.67, yaw: -1.64, pitch: -0.092 })
        at(t)
        terminal()
      }
      if (t >= 13.25 && last < 13.25) choose(1)
      if (t >= 15.5 && last < 15.5) choose(2)
      const buttons = document.querySelectorAll('.option')
      if (t > 12.49 && t < 13.25) buttons[1].classList.add('hot')
      if (t > 14.91 && t < 15.5) buttons[2].classList.add('hot')
      document.getElementById('panel').style.transform = 'scale(' + (1 + (t - 11) * 0.012) + ')'
    } else if (t < 20) {
      const u = (t - 17) / 3
      view(-12 - u * 14, 1.19 + u * 1.75, 4.65, 0.81 - 0.944 * u, 0.179 + u * 0.25, 63, 0.027)
      title(17, 19.94, 'MAINTENANCE   /   620K HELD', 'RELEASE THE<br><em>OLD SNAPSHOT.</em>')
    } else if (t < 22) {
      const u = (t - 20) / 2
      view(-51 + u * 3.7, 2.6 - u * 0.9, -15 - u * 12, -0.73 - u * 0.77, 0.205, 68, -0.025)
    } else if (t < 24.5) {
      const u = (t - 22) / 2.5
      view(6 + u * 12, 1.31 + u * 1.35, -52.9, -2.36 - u * 0.86, 0.12 + u * 0.14, 66)
      title(22, 24.49, 'ARCHIVE   /   93% FULL', 'SAVE THE <em>WAL.</em>')
    } else if (t < 26) {
      const u = (t - 24.5) / 1.5
      view(48.45 - u * 1.1, 1.68 + 0.04 * Math.sin(t * 22), 9 + u * 13, 2.75 - u * 1.02, 0.12, 74, -0.021)
    } else if (t < 28) {
      const u = (t - 26) / 2
      view(
        1.64 - u * 3.28,
        2.14 + u * 3.18,
        21 - u * 13,
        -0.21 + u * 0.28,
        0.356 - u * 0.33,
        62 + u * 8,
        0.018,
        t - 25,
      )
      fade = clamp((t - 27.62) * 2.68)
    } else {
      const u = (t - 28) / 5
      view(-2.1 + 0.64 * u, 1.52, 40 - u * 2.3, 0.079, 0.134, 57, 0, u * 5 + 0.28)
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
    ? [55, 130, 190, 247, 264, 306, 351, 384, 448, 502, 551, 610, 639, 712]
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
