// Chrome driver sequence for a direct ?pool link. Use a fresh profile.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, logs, output, url }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  const snap = async (tag) =>
    writeFileSync(
      output.replace('.png', '-' + tag + '.png'),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const until = async (expression) => {
    for (let i = 0; i < 180; i++) {
      if (await ev(expression)) return
      await sleep(80)
    }
    throw Error('Timeout: ' + expression)
  }
  const click = async (id) => {
    const [x, y] = await ev(
      '(()=>{const {left,top,width,height}=document.getElementById(' +
        JSON.stringify(id) +
        ').getBoundingClientRect();return [left+width/2,top+height/2]})()',
    )
    if (await ev('navigator.maxTouchPoints>0')) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      for (let type of ['mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, x, y })
    }
    await sleep(180)
  }

  const key = async (code, type = 'keydown') =>
    ev('dispatchEvent(new KeyboardEvent(' + JSON.stringify(type) + ',{code:' + JSON.stringify(code) + '}))')
  const hit = (sel) => ev('document.querySelector(' + JSON.stringify(sel) + ').click()')
  const err = () => console.log(logs.filter((s) => /error|exception/i.test(s)).slice(0, 4))
  const title = 'document.body.dataset.mode==="menu" && !document.getElementById("arrival")'
  const is = (mode) => "document.body.dataset.mode==='" + mode + "'"

  const profile = new URL(url).searchParams.get('bench')
  if (profile) {
    const phone = profile === 'phone'
    await send('Emulation.setCPUThrottlingRate', { rate: phone ? 4 : 2 })
    await send('Emulation.setDeviceMetricsOverride', {
      width: phone ? 390 : 1366,
      height: phone ? 844 : 768,
      deviceScaleFactor: phone ? 3 : 1,
      mobile: phone,
    })
    if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await send('Page.reload')
    await sleep(350)
  }
  await until(title)
  await click('start')
  await until(is('play'))
  const release = (code) => key(code, 'keyup')
  const walk = async (ms, run = true) => {
    await key('KeyW')
    if (run) await key('ShiftLeft')
    await sleep(ms)
    await release('KeyW')
    await release('ShiftLeft')
  }
  const stats = async (label, ms) => {
    const report = await ev(`(async()=>{
 const tick=()=>new Promise(r=>requestAnimationFrame(r))
 const frames=[]
 const start=await tick()
 let t=start
 while(t-start<${ms}){
  const n=await tick()
  frames.push(n-t)
  t=n
 }
 frames.sort((a,b)=>a-b)
 const c=document.querySelector('#world canvas')
 return {fps:Math.round(frames.length*10000/(t-start))/10,p95:Math.round(frames[Math.floor(.95*frames.length)]),hud:document.querySelector('#fps span').textContent,size:[c.width,c.height]}
})()`)
    console.log(label, report)
  }
  await walk(1110)
  await snap('rim')
  await walk(2250)
  await sleep(900)
  await until('!poolScan.hidden')
  await snap('wet')
  await key('KeyW')
  await stats('swim', 3600)
  await snap('wake')
  await release('KeyW')
  await snap('surface')
  await key('KeyC')
  await until("hud.classList.contains('submerged')")
  await sleep(850)
  await snap('dive')
  await release('KeyC')
  await until("!hud.classList.contains('submerged')")
  await sleep(350)
  await snap('rise')
  // Tapping should latch a dive even though the key is already up.
  await key('KeyC')
  await release('KeyC')
  await until("hud.classList.contains('submerged')")
  await sleep(750)
  assert.ok(await ev("hud.classList.contains('submerged')"))
  await key('Space')
  await release('Space')
  await until("!hud.classList.contains('submerged')")
  console.log('Hold, release, tap-to-dive and Space to surface passed')
  await stats('float', 2400)
  await snap('float')
  if (!profile) {
    for (const preset of ['Fast', 'Ultra', 'Auto']) {
      await click('fps')
      await sleep(400)
      await snap(preset)
      await stats(preset, 1700)
    }
  }
  await click('guide')
  await until('poolScan.hidden')
  await snap('out')
  err()
  assert.ok(
    !logs.some((l) =>
      /exception|shader error|gl_invalid|gl_invalid_operation|webgl: invalid|\[error\]/i.test(l),
    ),
  )
}
