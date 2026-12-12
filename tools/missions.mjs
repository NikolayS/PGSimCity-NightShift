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
    if (await ev("document.body.dataset.mode==='notes'")) {
      assert.match(await ev('panel.innerText'), /Read explainer/i)
      await ev("panel.querySelector('.primary').click()")
    }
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
  if (url.includes('tryLevels')) {
    await wait(340)
    for (
      let i = 0;
      i < 170 && !(await ev("document.querySelector('#arrival')?.dataset.started==='true'"));
      i++
    )
      await wait(90)
    assert.match(await ev('earlyPick.textContent'), /4 missions/)
    await snap('arrival')
    await ev('earlyPick.click()')
    for (let i = 0; i < 160 && !(await ev("!!document.querySelector('#preboard [data-mission]')")); i++)
      await wait(100)
    await ev("preboard.querySelector('[data-level=easy]').click()")
    await snap('early')
    await ev("preboard.querySelectorAll('[data-mission]')[4].click()")
    await ready('play')
    assert.match(await ev('location.search'), /difficulty=easy/)
    await route()
    await ev("hit('select',2);for(let i=0;i<10;i++)hit('build');tick(400000)")
    assert.equal(await ev('document.body.dataset.mode'), 'terminal')
    assert.match(await ev('panel.innerText'), /Unlimited tries/)
    assert.doesNotMatch(await ev('panel.innerText'), /−25/)
    await snap('unlimited')
    await ev("press('Escape');press('KeyP')")
    await panelAction('Choose mission')
    await ev(
      "panel.querySelector('[data-level=hard]').click();panel.querySelector('[data-mission]').click()",
    )
    await panelAction('Switch mission')
    await route()
    await ev('tick(20);tick(19000)')
    assert.equal(await ev("deadline.querySelector('b').innerText"), '3:41')
    await ev("press('Escape');tick(300000);press('KeyE');tick(0)")
    assert.equal(await ev("deadline.querySelector('b').innerText"), '3:41')
    await ev(
      "hit('select',read('select').findIndex(b=>b.innerText.includes('physical · 7D2')));hit('toggle',0)",
    )
    assert.match(await ev('panel.innerText'), /pg_createsubscriber -D/)
    assert.ok(await ev('panel.scrollWidth<=panel.clientWidth+1'))
    await ev("hit('preflight')")
    assert.match(await ev('dryResult.innerText'), /Still a physical standby/)
    assert.ok(await ev('panel.scrollWidth<=panel.clientWidth+1'))
    await snap('convert')
    await ev('consoleRequest.click();tick(199000)')
    assert.ok(await ev('ticket.open'))
    assert.equal(await ev("ticket.querySelector('time').textContent"), '0:22')
    assert.ok(await ev("deadline.classList.contains('urgent')"))
    await ev('ticket.close(); openSh.click(); tick(3000)')
    assert.ok(await ev('mux.open'))
    assert.equal(await ev("mux.querySelector('time').textContent"), '0:19')
    await ev('tick(20000)')
    assert.ok(!(await ev('ticket.open || mux.open')))
    assert.match(await ev('panel.innerText'), /deadline passed/)
    await snap('deadline')
    await panelAction('Retry incident')
    assert.equal(await ev("deadline.querySelector('b').innerText"), '4:00')
    await ev(
      "hit('select',read('select').findIndex(b=>b.innerText.includes('physical · 7D2')));hit('toggle',0);hit('convert',19);hit('convert',19)",
    )
    assert.equal(await ev('document.body.dataset.mode'), 'failed')
    assert.ok(!logs.some((l) => l.includes('EXCEPTION') || l.startsWith('[error]')), logs.join('\n'))
    console.log(
      'Preloader selection, unlimited Easy retries, paused timer, expiration, reset and Hard chance limit passed',
    )
    return
  }
  await ready()
  assert.match(await ev('start.innerText'), /Start solving/i)
  await wait(350)
  assert.match(await ev('dispatchDock.textContent'), /4 missions · 16 requests/)
  await snap('title')
  assert.equal(await ev("document.querySelectorAll('#dispatchDock [data-route]').length"), 4)
  await ev("document.querySelector('[data-route=rush]').click()")
  assert.equal(await ev("panel.querySelector('[aria-pressed=true]').dataset.campaign"), 'rush')
  await ev("press('Escape');choose.click()")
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
  await panelAction('Retry incident')
  assert.equal(await ev('document.body.dataset.mode'), 'terminal')
  assert.match(await ev('panel.innerText'), /2 chances left/)
  assert.equal(await ev("read('build').length"), 1)
  assert.equal(await ev("panel.querySelector('.crewNote').dataset.clip"), 'case-pg19-4-retry')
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
  assert.equal(await ev("panel.querySelector('.crewNote').dataset.clip"), 'case-pg19-4-solved')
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
  assert.match(await ev('playCampaign.innerText'), /resume mission/i)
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
    'PG19 default, 4 missions with 16 requests, paused switch, failure, retry, single REPACK, separate score, resume and all campaigns passed',
  )
}
