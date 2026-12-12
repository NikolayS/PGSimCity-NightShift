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
  const ready = async () => {
    await wait(400)
    for (let i = 0; i < 120; i++) {
      if (await ev("tick(0);document.body.dataset.mode==='menu'")) return
      await wait(200)
    }
    throw Error('Not ready ' + logs.slice(-3))
  }
  const rush = url.includes('rush')
  const field = url.includes('surge')
  const hard = url.includes('difficulty=hard')
  const study = !rush && !url.includes('recovery')
  await send('Page.navigate', { url: url + (url.includes('?') ? '&' : '?') + 'test=lab' })
  await ready()
  await snap('title')
  await ev('start.click();tick(16)')
  for (let stop = 0; stop < (study ? 10 : 6); stop++) {
    await ev("tick(16);fire('KeyR')")
    if (study && !stop) await snap('opening')
    if (field && (stop === 1 || stop === 3)) {
      // The phone HUD yields to the new dispatch until the voice banner clears.
      await ev('for(let i=0;i<85&&fieldRun.hidden;i++) tick(110)')
    }
    if (field && stop === 1) {
      assert.equal(await ev('fieldRun.hidden'), false)
      await ev("press('KeyB');tick(16)")
      await snap('field')
      await ev('for(let i=0;i<64;i++)tick(120)')
      assert.equal(await ev('fieldRun.dataset.status'), 'lost')
      await ev('fieldRun.click();tick(50)')
      let attempts = 0
      for (let i = 0; i < 30; i++) {
        const state = await ev(`(()=>{
          for(let n=0;n<12;n++){
            tick(100)
            if(['surge','lost','won'].includes(fieldRun.dataset.status))break
          }
          return fieldRun.dataset.status
        })()`)
        if (state === 'surge') {
          if (!attempts) {
            await snap('spike')
            const status = await ev('fieldRun.innerText')
            await ev("press('KeyP');for(let n=0;n<10;n++)tick(110);press('KeyP');tick(0)")
            assert.equal(await ev('fieldRun.innerText'), status)
            await ev("fire('KeyR')")
          }
          await ev("press('KeyB');tick(16)")
          attempts++
        }
        if (state === 'won') break
        assert.notEqual(state, 'lost')
      }
      assert.equal(attempts, 3)
      assert.equal(await ev('fieldRun.dataset.status'), 'won')
      await snap('won')
    }
    if (field && stop === 3) {
      assert.equal(await ev('fieldRun.hidden'), false)
      await ev("press('KeyB');tick(40)")
      await snap('scanner')
      await ev('for(let i=0;i<110;i++)tick(100)')
      assert.equal(await ev('fieldRun.dataset.status'), 'lost')
      await ev('fieldRun.click();tick(20)')
      for (let i = 0; i < 6; i++) {
        const state = await ev(`(()=>{
          if(/Buffer(ShareExclusive|Shared|Exclusive)/.test(fieldRun.innerText))press('KeyB')
          for(let k=0;k<30;k++)tick(100)
          return fieldRun.dataset.status
        })()`)
        if (state === 'won') break
        assert.equal(state, 'running')
      }
      assert.equal(await ev('fieldRun.dataset.status'), 'won')
      await snap('unlocked')
    }
    if (field && (stop === 1 || stop === 3)) {
      await ev('fieldRun.click()')
      assert.equal(await ev('document.body.dataset.mode'), 'streetNotes')
      assert.ok(await ev("panel.querySelectorAll('.explainer[open] .caseLinks a').length>=4"))
      await snap('field-notes-' + stop)
      await ev("press('Escape');fire('KeyR')")
    }
    let done = false
    for (let j = 0; j < 35 && !done; j++)
      done = await ev(`(()=>{for(let k=0;k<22&&document.querySelector('#use').hidden;k++){
   if(document.querySelector('#boost').textContent.includes('Boost now')&&!document.querySelector('#boost').hidden)press('Space')
   tick(118)
   }
   return !document.querySelector('#use').hidden})()`)
    await ev("fire('KeyR','keyup')")
    if (!done) {
      await snap('stuck')
      throw Error('No route to ' + stop)
    }
    await ev("press('KeyE')")
    console.log('Stop', stop, await ev("panel.querySelector('h2').textContent"))
    if (hard && stop % 2) {
      const gates = study
        ? [
            ['Hold the rename'],
            ['Trace holders'],
            ['gate_nn NOT NULL id NOT VALID · COMMIT', 'Backfill from verified'],
            ['Leader alone'],
            ['Switch to pg_repack', '--wait-timeout=90'],
          ]
        : rush
          ? [['Cancel the waiting'], ['Throttle the import'], ['Fence Green']]
          : [['Fetch history'], ['Try normal recovery'], ['Re-identify']]
      const preview = async (fragment) =>
        ev(
          `[...panel.querySelectorAll('[data-preview]')].find(b=>b.textContent.includes(${JSON.stringify(fragment)})).click()`,
        )
      for (const fragment of gates[(stop - 1) / 2]) {
        await ev('tick(50);tick(2100)')
        assert.ok(await ev('!!document.querySelector("#deadline")'))
        if (fragment === 'Switch to pg_repack') {
          await preview('200 ms')
          assert.ok(await ev('commitPlan.disabled'))
          assert.match(await ev('panel.innerText'), /copy lost/)
          assert.equal(await ev("panel.querySelector('.telemetry').dataset.flow"), 'offline')
          assert.match(await ev("panel.querySelector('.marginNote').textContent"), /Álvaro and Antonín/)
          await preview('90 s')
          assert.equal(await ev("panel.querySelector('.telemetry').dataset.flow"), 'wait')
          assert.match(await ev('panel.innerText'), /2,704,050/)
          await snap('outage')
        }
        await preview(fragment)
        if (fragment === 'Switch to pg_repack')
          assert.equal(await ev("panel.querySelector('.telemetry').dataset.flow"), 'retry')
        assert.equal(await ev('commitPlan.disabled'), false)
        assert.ok(await ev('panel.scrollWidth<=panel.clientWidth+1'))
        await snap('hard-' + stop + '-' + fragment.slice(0, 3))
        await ev('commitPlan.click()')
      }
      assert.ok(await ev('!document.getElementById("commitPlan")'))
    }
    if (study) {
      await snap('stop' + stop)
      const steps = [
        "hit('select',read('select').findIndex(b=>b.innerText.includes('physical · 7D2')));hit('toggle',0);hit('convert',18);hit('toggle',1);hit('toggle',2);hit('upgrade')",
        "hit('rate',360);hit('apply');hit('queue',15000);hit('fence');hit('sync');hit('route')",
        "for(const i of [0,1,3])hit('toggle',i);hit('wire')",
        "hit('select',read('select').findIndex(b=>/[56]\\d waits/.test(b.innerText)));hit('trace');for(let i=0;i<3;i++){hit('select',i);hit('test')} hit('select',read('select').findIndex(b=>+b.innerText.match(/([0-9]+) ms/)[1]<=25 && +b.innerText.match(/([0-9.]+) WAL/)[1]<=0.4));hit('deploy')",
        "hit('query',0);hit('query',2);hit('release')",
        "hit('explain');hit('toggle',1);hit('explain');hit('plan')",
        "for(let i=0;i<2;i++){const scores=read('select').map(b=>b.disabled||b.innerText.includes('disabled')?0:+b.innerText.match(/· ([0-9.]+)/)[1]);hit('select',scores.indexOf(Math.max(...scores)));hit('dispatch')}",
        "hit('select',2);hit('bench');hit('allocate')",
        "hit('select',2);hit('toggle',0);hit('toggle',1);hit('build')",
        "hit('select',read('select').findIndex(b=>b.innerText.includes('fresh snapshot')));hit('timeout',150);hit('toggle',1);hit('rehearse');hit('report',panel.innerText.includes('before the rewrite')?1:0)",
      ]
      if (field && stop === 1)
        steps[stop] = "hit('acceptRun');hit('queue',15000);hit('fence');hit('sync');hit('route')"
      if (hard && stop === 9)
        steps[stop] = "hit('report',panel.innerText.includes('before the rewrite')?1:0)"
      if (stop === 0 && !hard) {
        await ev(
          "hit('select',read('select').findIndex(b=>b.innerText.includes('physical · 7D2')));hit('toggle',0);hit('convert',19)",
        )
        assert.match(await ev("panel.querySelector('.note').innerText"), /Try again/)
        await snap('guidance')
        await ev("hit('toggle',0)")
      }
      if (stop === 3 && field) assert.match(await ev('panel.innerText'), /Radio bonus/)
      await ev(steps[stop])
    } else if (rush) {
      const moves = [
        "hit('respond',1);hit('respond',0)",
        "hit('respond',2);hit('respond',0);hit('respond',1)",
        "hit('factor',1);hit('tune')",
        "hit('space');hit('run');hit('wait');hit('retry');hit('swap')",
        "hit('prepare');hit('rate',1);hit('copy')",
        "hit('apply',2);hit('drain');hit('buffer',12000);hit('fence');hit('sync');hit('switch')",
      ]
      await snap('stop' + stop)
      await ev(moves[stop])
    } else {
      if (!stop) {
        await ev("hit('smoke',0);hit('smoke',1);hit('verify',0);hit('verify',1)")
        await snap('checks')
        await ev(
          `hit('take',[...document.querySelectorAll('.digests')].findIndex(el=>el.firstElementChild.textContent===el.lastElementChild.textContent))`,
        )
      }
      if (stop === 1) await ev("hit('replay')")
      if (stop === 2) {
        await ev("hit('restore');hit('host',2);hit('dry')")
        await snap('reset')
        await ev("hit('reset');hit('dump')")
      }
      if (stop === 3) {
        await ev("hit('rebuild')")
        await snap('ledger')
        await ev(
          "hit('receipt',read('receipt').findIndex(b=>b.children[1].textContent!==b.children[2].textContent));hit('audit')",
        )
      }
      if (stop === 4) {
        await snap('page')
        await ev(
          `for(const i of read('slot').filter(b=>b.innerText.toLowerCase().includes('inspect')).map(b=>+b.dataset.n)){hit('slot',i);hit(panel.innerText.includes('xmin')?'freeze':'kill')}hit('extract')`,
        )
      }
      if (stop === 5)
        await ev(
          "hit('booking',read('booking').findIndex(b=>!document.querySelector('.instrument b').textContent.includes(b.textContent)));hit('validate')",
        )
    }
    if (stop % 2 === 1) {
      assert.match(await ev('heading.textContent'), /Drill passed/)
      assert.equal(await ev("panel.querySelector('.explainer').open"), false)
      if (stop === 1) await snap('resolved')
      await ev("panel.querySelector('.explainer summary').click()")
      assert.ok(
        await ev(
          "panel.querySelectorAll('.caseLinks a').length>=4&&panel.scrollWidth<=panel.clientWidth+1",
        ),
      )
      if (hard) assert.match(await ev('panel.innerText'), /Hard · Escalation/i)
      if (stop === 1 || stop === 9) await snap('explainer' + stop)
      await ev("press('Escape')")
      assert.equal(await ev("panel.querySelector('.explainer').open"), false)
      await ev("panel.querySelector('.labResult summary').click()")
      assert.match(
        await ev("panel.querySelector('.labResult').innerText"),
        study ? (stop < 6 ? /18\.7 and 19\.0/ : /PostgreSQL 19\.0/i) : /PostgreSQL (17|18|19)/i,
      )
      if (stop === 9 || stop === 5) await snap('evidence')
      await ev("panel.querySelector('.primary').click();tick(16)")
      if (stop === 1) {
        await send('Page.reload')
        await ready()
        assert.match(await ev('start.innerText'), /Resume/i)
        await ev('start.click();tick(16)')
      }
    } else {
      assert.equal(await ev('document.body.dataset.mode'), 'notes')
      assert.equal(await ev('!!panel.querySelector("#deadline")'), false)
      assert.equal(await ev('panel.querySelector(".explainer").open'), false)
      if (stop === 0) await snap('first')
      await ev("panel.querySelector('.explainer summary').click();tick(500000)")
      assert.match(await ev('panel.innerText'), /How to verify/i)
      assert.ok(
        await ev(
          "panel.querySelectorAll('.caseLinks a').length>=4&&panel.scrollWidth<=panel.clientWidth+1",
        ),
      )
      if (stop === 0) await snap('first-open')
      await ev("press('Escape');press('KeyE');tick(16)")
      assert.equal(await ev('document.body.dataset.mode'), 'play')
    }
  }
  await snap('complete')
  assert.equal(await ev('document.body.dataset.mode'), 'complete')
  assert.equal(await ev("panel.querySelectorAll('.missionNotes .explainer').length"), study ? 5 : 3)
  await ev("panel.querySelector('.missionNotes summary').click()")
  assert.match(await ev('panel.innerText'), /How to verify/i)
  await ev("press('Escape')")
  assert.equal(await ev("!!panel.querySelector('.explainer[open]')"), false)
  assert.match(await ev('panel.innerText'), study ? /1000 \/ 1000/ : /600 \/ 600/)
  assert.ok(!logs.some((l) => l.includes('EXCEPTION') || l.startsWith('[error]')), logs.join('\n'))
}
