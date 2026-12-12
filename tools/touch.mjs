import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, logs, output }) {
  const ev = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
  const snap = async (name) =>
    writeFileSync(
      output.replace('.png', name + '.png'),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await send('Page.reload')
  const wait = (t) => new Promise((r) => setTimeout(r, t))
  await wait(400)
  for (let i = 0; i < 125 && (await ev("document.body.dataset.mode!=='menu'")); i++) await wait(200)
  const touch = async (id, start = true) => {
    const xy = await ev(
      "(()=>{const b=document.getElementById('" +
        id +
        "').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()",
    )
    await send('Input.dispatchTouchEvent', {
      type: start ? 'touchStart' : 'touchEnd',
      touchPoints: start ? [xy] : [],
    })
  }
  const tap = async (id) => {
    await touch(id)
    await touch(id, false)
    await wait(350)
  }
  await tap('start')
  assert.equal(await ev('document.body.dataset.mode'), 'play')
  assert.equal(await ev('street.textContent'), 'Arrivals Ave')
  await snap('-street')
  await tap('map')
  assert.equal(await ev("map.getAttribute('aria-expanded')"), 'true')
  assert.match(await ev('mapGoal.innerText'), /backend row/i)
  await snap('-map')
  await tap('map')
  assert.equal(await ev("map.getAttribute('aria-expanded')"), 'false')
  await touch('guide')
  for (let i = 0; i < 70 && (await ev("document.querySelector('#use').hidden")); i++) await wait(150)
  await touch('guide', false)
  await tap('use')
  await snap('-console')
  assert.equal(await ev('document.body.dataset.mode'), 'terminal')
  console.log('Touch UI reached the first console')
}
