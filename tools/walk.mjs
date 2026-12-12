// CDP_SEQUENCE module for PGSimCity's gated tools/shoot.mjs driver.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, logs, output, url }) {
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails)
      throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }
  const sleep = (t) => new Promise((r) => setTimeout(r, t))
  const screenshot = async (name) => {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(output.replace('.png', '-' + name + '.png'), Buffer.from(shot.data, 'base64'))
  }
  async function ready() {
    for (let j = 0; j < 100; j++) {
      if (await evaluate("window.tick?.(0);document.body?.dataset.mode==='menu'")) return
      await sleep(150)
    }
    throw Error('Title did not load')
  }
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    let pending=[],time=0
    window.requestAnimationFrame=f=>pending.push(f)
    window.tick=ms=>{time+=ms;const queue=pending;pending=[];queue.forEach(f=>f(time))}
    window.fire=(code,action='keydown')=>window.dispatchEvent(new KeyboardEvent(action,{code}))
    window.press=code=>{fire(code);fire(code,'keyup')}
    window.walk=(code,meters)=>{
      fire(code);fire('ShiftLeft')
      let ms=meters/8.4*1000
      while(ms>.001){tick(Math.min(110,ms));ms-=110}
      fire('ShiftLeft','keyup');fire(code,'keyup');tick(1)
    }
  `,
  })
  await send('Page.navigate', { url: url + '?walk=test' })
  await sleep(250)
  await ready()
  await evaluate(
    "tick(1);document.getElementById('help').click();press('Escape');document.getElementById('start').click();tick(16);press('KeyP')",
  )
  assert.equal(await evaluate('document.body.dataset.mode'), 'pause')
  await evaluate("press('KeyP');tick(16)")
  const paths = [
    [
      ['W', 22],
      ['D', 6],
    ],
    [
      ['A', 3],
      ['W', 20],
      ['A', 22],
      ['W', 2],
    ],
    [
      ['S', 2],
      ['A', 27],
      ['W', 23],
      ['D', 4],
    ],
    [
      ['A', 4],
      ['W', 18],
      ['D', 63],
      ['S', 3],
    ],
    [
      ['W', 4],
      ['D', 29],
      ['S', 68],
      ['A', 4],
    ],
  ]
  const answers = [
    [2, 3],
    [1, 2],
    [3, 1],
    [2, 3],
    [1, 2],
  ]
  for (const [i, path] of paths.entries()) {
    for (const [code, n] of path) await evaluate("walk('Key" + code + "'," + n + ')')
    await screenshot('approach' + i)
    assert.equal(await evaluate("document.getElementById('use').hidden"), false, 'expected console ' + i)
    await evaluate("press('KeyE')")
    if (!i) {
      await evaluate("press('Digit1')")
      assert.match(await evaluate("document.querySelector('.note').textContent"), /own process/)
      await screenshot('retry')
    }
    for (const a of answers[i]) {
      assert.equal(await evaluate('document.body.dataset.mode'), 'terminal')
      await evaluate("press('Digit" + a + "')")
    }
    assert.match(await evaluate("document.querySelector('#heading').textContent"), /restored/)
    await evaluate("document.querySelector('#panel .primary').click();tick(20)")
    if (!i) {
      const checkpoint = await evaluate("localStorage.getItem('nightshift.v1')")
      assert.equal(JSON.parse(checkpoint).index, 1)
      await send('Page.reload')
      await sleep(400)
      await ready()
      assert.equal(await evaluate("document.querySelector('#start span').textContent"), 'Resume shift')
      await evaluate('start.click();tick(16)')
      assert.equal(await evaluate("document.getElementById('mission').textContent"), 'The old snapshot')
      // Restart from spawn to exercise the full route with the initial heading.
      await evaluate(
        "press('KeyP');document.querySelector('#panel .actions button:last-child').click();document.querySelector('#panel .actions button:last-child').click();tick(20);walk('KeyW',22);walk('KeyD',6);press('KeyE');press('Digit1');press('Digit2');press('Digit3');document.querySelector('#panel .primary').click();tick(20)",
      )
    }
    console.log('Passed', i + 1)
  }
  assert.equal(await evaluate('document.body.dataset.mode'), 'complete')
  assert.match(await evaluate('document.querySelector("#panel h3").textContent'), /975/)
  assert.equal(await evaluate("localStorage.getItem('nightshift.v1')"), null)
  await screenshot('complete')
  assert.ok(!logs.some((l) => l.includes('EXCEPTION') || l.startsWith('[error]')), logs.join('\n'))
}
