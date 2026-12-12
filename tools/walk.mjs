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
  `,
  })
  await send('Page.navigate', { url: url + (url.includes('?') ? '&' : '?') + 'classic&walk=test' })
  await sleep(250)
  await ready()
  await evaluate(
    "tick(1);document.getElementById('help').click();press('Escape');document.getElementById('start').click();tick(16);press('KeyP')",
  )
  assert.equal(await evaluate('document.body.dataset.mode'), 'pause')
  await evaluate("press('KeyP');tick(16)")
  const hard = url.includes('difficulty=hard')
  const saveKey = 'nightshift.pg.v3' + (hard ? '.hard' : '')
  const answers = [[2], [3], [1, 2], [3, 1], [2], [3], [1, 2]]
  let boosts = 0
  for (const [i, choices] of answers.entries()) {
    await evaluate("fire('KeyR')")
    for (let j = 0; j < 32; j++) {
      const [done, n] = await evaluate(`(()=>{
        let n=0
        for(let k=0;k<18&&document.querySelector('#use').hidden;k++){
          if(document.querySelector('#boost').textContent.includes('Boost now')&&!document.querySelector('#boost').hidden){press('Space');n++}
          tick(118)
        }
        return [!document.querySelector('#use').hidden,n]
      })()`)
      boosts += n
      if (done) break
    }
    await evaluate("fire('KeyR','keyup')")
    await screenshot('approach' + i)
    assert.equal(await evaluate("document.getElementById('use').hidden"), false, 'expected console ' + i)
    await evaluate("press('KeyE')")
    if (!i) {
      await evaluate("press('Digit1')")
      assert.match(await evaluate("document.querySelector('.note').textContent"), /own process/)
      await screenshot('retry')
    }
    if (i === 2 || i === 6) {
      assert.equal(await evaluate("!!document.querySelector('#observe')"), true)
      await evaluate("press('KeyE')")
      assert.match(await evaluate("document.querySelector('#panel pre').textContent"), /\+5 s/)
    }
    for (const a of choices) {
      if (hard && (await evaluate("!!document.getElementById('commitPlan')"))) {
        const answer = [
          'Match pg_prepared',
          'Identify the consumer',
          '1 GiB',
          'Return failure',
          'No byte gap',
        ][[1, 2, 3, 5, 6].indexOf(i)]
        assert.ok(answer)
        await evaluate(
          `press('Digit1');[...document.querySelectorAll('[data-preview]')].find(b=>b.textContent.startsWith(${JSON.stringify(answer)})).click();commitPlan.click()`,
        )
        assert.ok(await evaluate("!document.getElementById('commitPlan')"))
      }
      assert.equal(await evaluate('document.body.dataset.mode'), 'terminal')
      if (i === 3 && a === 1) {
        await evaluate("document.querySelectorAll('[data-budget]')[1].click()")
        assert.match(await evaluate("document.querySelector('#result').textContent"), /[1-9]\d* new files/)
        await evaluate("document.querySelectorAll('[data-budget]')[2].click()")
        assert.match(await evaluate("document.querySelector('#result').textContent"), / 0 new files/)
        await screenshot('lab')
      }
      await evaluate("press('Digit" + a + "')")
      if (await evaluate("document.body.dataset.mode==='notes'")) {
        await evaluate("panel.querySelector('.explainer summary').click();tick(500000)")
        assert.match(await evaluate('panel.innerText'), /How to verify/i)
        assert.ok(await evaluate("panel.querySelectorAll('.caseLinks a').length>=4"))
        await evaluate("press('Escape');panel.querySelector('.primary').click()")
      }
    }
    console.log('Reached stop', i + 1, 'boosts', boosts)
    if (i === 0 || i === 4) {
      assert.equal(await evaluate('document.body.dataset.mode'), 'play')
      await evaluate('tick(20)')
      continue
    }
    assert.match(await evaluate("document.querySelector('#heading').textContent"), /restored/)
    await evaluate("document.querySelector('.explainer summary').click()")
    assert.match(await evaluate("document.querySelector('.explainer').innerText"), /How to verify/i)
    await evaluate("press('Escape')")
    await evaluate("panel.querySelector('.labResult summary').click()")
    assert.match(await evaluate("panel.querySelector('.labResult').innerText"), /18.7/)
    await evaluate("document.querySelector('#panel .primary').click();tick(20)")
    if (i === 1) {
      const checkpoint = await evaluate(`localStorage.getItem('${saveKey}')`)
      assert.equal(JSON.parse(checkpoint).index, 1)
      await send('Page.reload')
      await sleep(400)
      await ready()
      assert.equal(await evaluate("document.querySelector('#start span').textContent"), 'Resume shift')
      await evaluate('start.click();tick(16)')
      assert.equal(await evaluate("document.getElementById('mission').textContent"), 'The old snapshot')
    }
  }
  assert.ok(boosts > 0)
  assert.equal(await evaluate('document.body.dataset.mode'), 'complete')
  assert.equal(await evaluate("panel.querySelectorAll('.missionNotes .explainer').length"), 5)
  assert.match(await evaluate('document.querySelector("#panel h3").textContent'), /975/)
  assert.equal(await evaluate(`localStorage.getItem('${saveKey}')`), null)
  await screenshot('complete')
  assert.ok(!logs.some((l) => l.includes('EXCEPTION') || l.startsWith('[error]')), logs.join('\n'))
}
