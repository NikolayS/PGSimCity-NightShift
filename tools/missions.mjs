// End-to-end tests move with actual keys and read puzzle evidence from the UI.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, logs, output, url }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails)
      throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const wait = (t) => new Promise((resolve) => setTimeout(resolve, t))
  const snap = async (name) =>
    writeFileSync(
      output.replace('.png', '-' + name + '.png'),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
 let pending=[],time=0
 window.requestAnimationFrame=f=>pending.push(f)
 window.tick=ms=>{time+=ms;const q=pending;pending=[];q.forEach(f=>f(time))}
 window.fire=(code,action='keydown')=>window.dispatchEvent(new KeyboardEvent(action,{code}))
 window.press=code=>{fire(code);fire(code,'keyup')}
 window.read=op=>[...document.querySelectorAll('[data-op="'+op+'"]')]
 window.hit=(op,n)=>{const b=read(op).find(b=>n===undefined||+b.dataset.n===n);if(!b||b.disabled)throw Error('Unavailable '+op+'/'+n+' '+document.getElementById('panel').innerText);b.click()}
 `,
  })
  const ready = async (mode = 'menu') => {
    await wait(300)
    for (let i = 0; i < 320; i++) {
      if (await ev("typeof tick==='function' && (tick(0),document.body?.dataset.mode==='" + mode + "')"))
        return
      await wait(180)
    }
    throw Error('City not ready ' + logs.slice(-3))
  }
  const panelAction = async (text) =>
    ev(
      `[...panel.querySelectorAll('.actions button')].find(b=>b.textContent===${JSON.stringify(text)}).click();tick(16)`,
    )
  const route = async () => {
    await ev("tick(16);fire('KeyR')")
    for (let j = 0; j < 45; j++) {
      if (
        await ev(
          "(()=>{for(let i=0;i<18&&document.querySelector('#use').hidden;i++)tick(115);return !document.querySelector('#use').hidden})()",
        )
      ) {
        await ev("fire('KeyR','keyup');press('KeyE')")
        return
      }
    }
    throw Error('Route blocked')
  }
  await send('Page.reload')
  await ready()
  assert.match(await ev('start.innerText'), /Start PG19/i)
  await wait(350)
  await snap('title')
  await ev('choose.click()')
  assert.equal(await ev('panel.querySelector("[aria-pressed=true]").dataset.campaign'), 'pg19')
  await snap('picker')
  for (const [key, n] of Object.entries({ pg19: 5, rush: 3, recovery: 3, classic: 5 })) {
    await ev(`document.querySelector('[data-campaign="${key}"]').click()`)
    assert.equal(await ev("panel.querySelectorAll('[data-mission]').length"), n)
    assert.ok(await ev('panel.scrollWidth<=panel.clientWidth+1'))
  }
  await ev("press('Escape');start.click();tick(16);press('KeyP')")
  assert.match(await ev('panel.innerText'), /The city runs on PostgreSQL 18/)
  await snap('pause')
  await panelAction('Choose mission')
  await ev('document.querySelector(\'[data-mission="4"]\').click()')
  await panelAction('Keep playing')
  assert.equal(await ev('mission.innerText.toLowerCase()'), 'the crossing')
  // A checkpoint earned earlier must remain unchanged after a standalone mission.
  await ev(
    `window.slot='nightshift.study.v1'; window.fixture=JSON.stringify({index:1,seed:21,pulses:1,misses:0,seconds:45,x:0,z:-151,relay:0,discarded:0});localStorage.setItem(slot,fixture);press('KeyP')`,
  )
  await panelAction('Choose mission')
  await ev('document.querySelector(\'[data-mission="4"]\').click()')
  await panelAction('Switch mission')
  assert.equal(await ev('mission.innerText.toLowerCase()'), 'the last swap')
  assert.match(await ev('clock.innerText'), /•\s+0 PT/)
  await snap('single')
  await route()
  await ev("hit('select',2);hit('toggle',0);hit('toggle',1);hit('build')")
  await route()
  await ev(
    "hit('select',read('select').findIndex(b=>b.innerText.includes('dump holds')));hit('timeout',30);hit('rehearse')",
  )
  assert.match(await ev('panel.innerText'), /Last chance/)
  await ev("panel.querySelector('summary').click()")
  await snap('hint')
  await ev("hit('rehearse')")
  assert.equal(await ev('document.body.dataset.mode'), 'failed')
  assert.match(await ev('panel.innerText'), /lock_timeout expired/)
  await snap('failed')
  await panelAction('Retry mission')
  assert.equal(await ev('document.body.dataset.mode'), 'terminal')
  assert.match(await ev('panel.innerText'), /2 chances left/)
  assert.equal(await ev("read('build').length"), 1)
  await snap('retry')
  assert.ok(await ev('localStorage.getItem(slot)===fixture'))
  await panelAction('Back to storage')
  await route()
  await ev("hit('select',2);hit('toggle',0);hit('toggle',1);hit('build')")
  await route()
  await ev(
    "hit('select',read('select').findIndex(b=>b.innerText.includes('fresh snapshot')));hit('timeout',150);hit('toggle',1);hit('rehearse');hit('report',panel.innerText.includes('before the rewrite')?1:0)",
  )
  assert.match(await ev('panel.innerText'), /200 \/ 200/)
  await snap('report')
  await ev("panel.querySelector('.explainer summary').click()")
  assert.match(await ev('panel.innerText'), /ACCESS EXCLUSIVE/)
  assert.ok(await ev('panel.scrollWidth<=panel.clientWidth+1'))
  await snap('reading')
  await ev("press('Escape')")
  assert.ok(await ev('localStorage.getItem(slot)===fixture'))
  await panelAction('Choose mission')
  await snap('checkpoint')
  assert.equal(await ev("panel.querySelectorAll('.explainer').length"), 2)
  await ev(`panel.querySelector('[data-mission="4"] + details summary').click()`)
  assert.match(await ev('panel.innerText'), /ACCESS EXCLUSIVE/)
  await ev("press('Escape')")
  assert.match(await ev('playCampaign.innerText'), /resume campaign/i)
  await ev('playCampaign.click();tick(16)')
  assert.equal(await ev('mission.innerText.toLowerCase()'), 'a silent pager')
  assert.match(await ev('clock.innerText'), /200 PT/)
  for (const [key, index, name] of [
    ['recovery', 2, 'ghost passengers'],
    ['rush', 1, 'the cleanup crew'],
    ['classic', 3, 'the stalled archive'],
  ]) {
    await ev("press('KeyP')")
    await panelAction('Choose mission')
    await ev(
      `document.querySelector('[data-campaign="${key}"]').click();document.querySelector('[data-mission="${index}"]').click()`,
    )
    await panelAction('Switch mission')
    assert.equal(await ev('mission.innerText.toLowerCase()'), name)
    assert.match(await ev('clock.innerText'), /•\s+0 PT/)
  }
  assert.ok(await ev('localStorage.getItem(slot)===fixture'))
  await send('Page.navigate', { url: url + (url.includes('?') ? '&' : '?') + 'missions' })
  await ready('missions')
  assert.match(await ev('panel.innerText'), /REPACK/)
  assert.ok(await ev(`!!panel.querySelector('[data-mission="4"] + details')`))
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')), logs.join('\n'))
  console.log(
    'PG19 default, 16 missions, paused switch, failure, retry, single REPACK, separate score, resume and all campaigns passed',
  )
}
