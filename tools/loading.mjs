// Production-build check for the PGSimCity Chrome driver. Failure cases intentionally
// interrupt requests in this temporary browser profile before retrying the same URL.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, output, logs }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  async function until(expression) {
    for (let n = 0; n < 200; n++) {
      if (await ev(expression)) return
      await wait(100)
    }
    throw Error(expression + ' • ' + (await ev('document.body.innerText')))
  }
  const snap = async (name) =>
    writeFileSync(
      output.replace('.png', '-' + name + '.png'),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    window.stepsSeen = []
    new MutationObserver(() => {
      const current = document.querySelector('#boarding [aria-current]')
      if (current && current.textContent !== stepsSeen.at(-1)?.[0]) {
        stepsSeen.push([current.textContent, Math.round(performance.now())])
      }
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current'] })
  `,
  })
  async function reload(retry = false) {
    await ev('window.outgoing = true')
    if (retry) await ev("document.querySelector('.retry').click()")
    else await send('Page.reload')
    await wait(200)
    await until('!window.outgoing && window.stepsSeen?.length')
  }
  async function ready() {
    await until("document.body?.dataset.mode==='menu' && !document.getElementById('arrival')")
    const seen = await ev('stepsSeen')
    assert.deepEqual(
      seen.map(([name]) => name),
      ['Engine', 'Map', 'Textures', 'Lighting', 'Render'],
    )
    assert.ok(
      await ev("!document.getElementById('start').disabled && !!document.querySelector('#world canvas')"),
    )
    console.log(
      'Milestones (ms)',
      seen,
      'First paint',
      await ev("performance.getEntriesByType('paint')[0]?.startTime"),
    )
  }

  await send('Network.enable')
  await send('Network.setCacheDisabled', { cacheDisabled: true })
  await send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 120,
    downloadThroughput: 650000,
    uploadThroughput: 600000,
  })
  await reload()
  await until("document.querySelector('#arrival picture img.ready')?.naturalWidth>0")
  assert.equal(
    await ev("document.querySelector('#boarding li[aria-current]').innerText.toLowerCase()"),
    'engine',
  )
  assert.equal(await ev("document.getElementById('menu').offsetWidth"), 0)
  await snap('engine')
  await until("document.querySelector('#activity')?.textContent.includes('Textures loaded')")
  assert.equal(await ev("document.querySelector('#arrival').style.getPropertyValue('--done')"), '0.5')
  await snap('texture')
  await ready()
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')))
  await send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })
  for (const [path, stage] of [
    ['*assets/index-*.js*', 'Engine'],
    ['*assets/main-*.js*', 'Engine'],
    ['*asphalt-normal.jpg*', 'Textures'],
  ]) {
    await send('Network.setBlockedURLs', { urls: [path] })
    await reload()
    await until("document.body?.dataset.mode==='error' && document.querySelector('.retry')?.offsetWidth>0")
    await wait(400)
    assert.match(await ev("document.querySelector('.kicker').textContent"), new RegExp(stage))
    assert.match(await ev("document.getElementById('activity').textContent"), /connection/)
    await snap('failure-' + stage)
    console.log('Detected interruption', path)
  }
  await send('Network.setBlockedURLs', { urls: [] })
  await send('Network.setCacheDisabled', { cacheDisabled: false })
  await reload(true)
  await ready()
  await reload()
  await ready()
  await ev("document.getElementById('start').click()")
  assert.equal(await ev('document.body.dataset.mode'), 'play')
}
