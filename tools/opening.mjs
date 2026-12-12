// Run against the root URL in a fresh PGSimCity Chrome driver profile.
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

  const navigate = async (search) => {
    await ev('window.departing=true')
    await send('Page.navigate', { url: new URL(search || './', url).href })
    await sleep(180)
    await until('!window.departing && document.body?.dataset.mode')
  }
  const movie = 'document.querySelector("#opening[open] video")'
  const ready = 'document.querySelector(".filmStatus span")?.textContent==="City ready"'
  const title = 'document.body.dataset.mode==="menu" && !document.querySelector("#arrival")'
  const key = async (code, key, windowsVirtualKeyCode) => {
    for (const type of ['rawKeyDown', 'keyUp'])
      await send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode })
  }
  const noMovie = async () => {
    await until(title)
    assert.equal(
      await ev(
        'performance.getEntriesByType("resource").some(r=>r.name.includes("night-shift-intro.mp4"))',
      ),
      false,
    )
  }

  await until(movie + '?.currentTime > 0')
  await until(ready)
  assert.equal(await ev('document.body.dataset.mode'), 'loading')
  assert.equal(await ev(movie + '.duration'), 54)
  await snap('ready')
  if (await ev(movie + '.muted')) {
    assert.ok(await ev('filmAudio.classList.contains("blocked")'))
    await click('filmAudio')
    assert.equal(await ev(movie + '.muted'), false)
  }
  await key('KeyM', 'm', 77)
  assert.equal(await ev(movie + '.muted'), true)
  await click('filmPause')
  assert.ok(await ev(movie + '.paused'))
  await click('filmPause')
  await until('!' + movie + '.paused')
  assert.equal(await ev(movie + '.muted'), true, 'Resume must preserve an explicit mute')
  await click('filmSkip')
  await until(title)
  assert.equal(await ev('sound.getAttribute("aria-label")'), 'Turn on audio')
  await navigate('')
  await noMovie()
  console.log('Shared mute, skip and return visit passed')

  const meter = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      const connect = AudioBufferSourceNode.prototype.connect
      AudioBufferSourceNode.prototype.connect = function (target, ...args) {
        if (target instanceof AnalyserNode) window.dispatchMeter = target
        return connect.call(this, target, ...args)
      }
      window.dispatchAudio = () => {
        if (!window.dispatchMeter || dispatchMeter.context.state !== 'running') return false
        const samples = new Uint8Array(256)
        dispatchMeter.getByteTimeDomainData(samples)
        return samples.some(value => Math.abs(value-128) > 3)
      }
    `,
  })
  await navigate('?trailer')
  await until(ready)
  await until(movie + '?.currentTime>0')
  await key('KeyA', 'a', 65)
  assert.equal(await ev(movie + '.muted'), false, 'Ordinary key unlocks policy-muted trailer')
  await click('filmPick')
  await until('document.querySelector("#preboard[open] #playCampaign")')
  assert.equal(await ev('document.querySelectorAll("#preboard [data-campaign]").length'), 4)
  assert.equal(await ev('document.querySelector("#preboard [aria-pressed=true]").dataset.campaign'), 'pg19')
  await snap('choose')
  await click('playCampaign')
  await until('document.body.dataset.mode==="play"')
  await until('dispatchAudio()')
  console.log('First dispatch audible after render')

  await navigate('?trailer')
  await until(ready)
  await until(movie + '?.currentTime>0')
  await ev(movie + '.currentTime=53.5')
  await until(title)
  console.log('Natural end passed')

  // Hold the game before the map stage to make an early exit deterministic.
  const hold = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
 const load=document.fonts.load.bind(document.fonts)
 const pending=new Promise(resolve=>window.release=resolve)
 document.fonts.load=async(...args)=>{await pending;return load(...args)}
`,
  })
  await navigate('?trailer')
  await until(movie + '?.currentTime>0')
  await snap('building')
  await click('filmPause')
  await click('filmPause')
  await until('!' + movie + '.paused')
  assert.equal(await ev(movie + '.muted'), false, 'Resume restores autoplay sound')
  await key('Escape', 'Escape', 27)
  await until('!document.querySelector("#opening")')
  assert.equal(await ev('document.body.dataset.mode'), 'loading')
  await ev('release()')
  await until(title)
  await navigate('?trailer')
  await until(movie + '?.currentTime>0')
  await click('filmPick')
  await until('document.querySelector("#preboard[open] #playCampaign")')
  await click('playCampaign')
  assert.equal(await ev('document.body.dataset.mode'), 'loading')
  await ev('release()')
  await until('document.body.dataset.mode==="play"')
  await until('dispatchAudio()')
  await send('Page.removeScriptToEvaluateOnNewDocument', meter)
  await send('Page.removeScriptToEvaluateOnNewDocument', hold)
  console.log('Escape and mission choice before render passed')

  await ev('sessionStorage.clear()')
  await navigate('?pg19')
  await noMovie()
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })
  await navigate('')
  await noMovie()
  await send('Emulation.setEmulatedMedia', { features: [] })
  assert.ok(
    !logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')),
    logs.slice(-3).join('\n'),
  )
  console.log('Direct visit and reduced motion bypass passed')

  // Only the movie fails. The city must still open without input.
  await send('Network.enable')
  await send('Network.setCacheDisabled', { cacheDisabled: true })
  await send('Network.setBlockedURLs', { urls: ['*night-shift-intro.mp4*'] })
  await navigate('?trailer')
  await until(title)
  await send('Network.setBlockedURLs', { urls: [] })
  await send('Network.setCacheDisabled', { cacheDisabled: false })
  console.log('Unavailable movie fallback passed')
}
