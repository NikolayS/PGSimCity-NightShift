// End-to-end tests move with actual keys and read puzzle evidence from the UI.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, logs, output, url }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    })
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

  const local = url.startsWith('http://127.0.0.1:5197/')
  await send('Page.navigate', { url })
  await ready()
  await ev(`window.realFetch=window.fetch
    window.sent=[]
    window.fetch=(target,opts)=>{
      if(target!=='/_crew')return realFetch(target,opts)
      sent.push(JSON.parse(opts.body))
      return Promise.resolve(Response.json({reply:'Test CLI reply <em>plain</em>'}))
    }
    window.modelCalls=0
    Object.defineProperty(window,'LanguageModel',{configurable:true, value:{
      availability:async()=>'available',
      create:async()=>({destroy:()=>window.released=true,prompt:async(prompt,opts)=>{
       modelCalls++
       if(modelCalls===1)return 'Local model <em>plain</em>'
       return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason)))
      }})
    }})
    window.fit=()=>aiDesk.scrollWidth<=aiDesk.clientWidth+1
    start.click();tick(16)`)
  await snap('hud')
  await ev("press('KeyI')")
  assert.equal(await ev('aiDesk.open && fit() && !callPane.hidden'), true)
  assert.match(await ev('callPane.innerText'), /pg_createsubscriber/)
  assert.equal(await ev('document.querySelectorAll(".deskLinks a").length'), 13)
  await snap('call')
  await ev('reviewCall.click();challenge.click()')
  assert.match(await ev('ruling.innerText'), /Good call/)
  await snap('vote')
  assert.deepEqual(await ev('[sent.length,modelCalls]'), [0, 0])
  await ev('deskClose.click()')
  await wait(90)
  await ev("press('KeyT');tick(16)")
  assert.equal(await ev('document.body.dataset.mode'), 'dialogue')
  await snap('npc')
  await ev("panel.querySelector('.deskLink').click()")
  assert.equal(
    await ev(
      'fit() && !askPane.hidden && askCrew.textContent===heading.textContent && deskQuestion.readOnly',
    ),
    true,
  )
  assert.match(await ev("showBrief.querySelector('textarea').value"), /away from the terminal/)
  await snap('ask')
  await ev(
    "askSelf.click();deskQuestion.value='Why wait?';deskQuestion.dispatchEvent(new Event('input'));press('KeyP');press('KeyM');press('Digit1');tick(2000)",
  )
  assert.equal(await ev('document.body.dataset.mode'), 'dialogue')
  await ev('deskReturn.click()')
  await wait(90)
  await ev(
    "press('KeyT');fire('KeyR');for(let i=0;i<450&&document.querySelector('#use').hidden;i++)tick(110);fire('KeyR','keyup');press('KeyE');tick(30);tick(1200)",
  )
  assert.equal(await ev('document.body.dataset.mode'), 'terminal')
  await snap('console')
  const clock = await ev('deadline.innerText')
  await ev("panel.querySelector('.deskLink').click();tick(330000);peerTab.click()")
  assert.equal(await ev('deadline.innerText'), clock)
  assert.match(await ev('ruling.innerText'), /Good call/)
  await ev('askTab.click(); showBrief.open=true')
  const prompt = await ev("showBrief.querySelector('textarea').value")
  assert.match(prompt, /7D2/)
  assert.doesNotMatch(prompt, /Get a hint|AI desk|750000|Matching the destination/)
  await snap('brief')
  await ev("showBrief.open=false;document.querySelector('.deskProviders button').click()")
  assert.equal(await ev('askNow.textContent'), local ? 'Ask Codex' : 'Copy for Codex')
  if (local) {
    await ev('askNow.click()')
    await wait(50)
    assert.deepEqual(await ev('[sent[0].provider,sent[0].prompt]'), ['Codex', prompt])
  } else {
    await ev(
      `importReply.click();externalReply.value='Copied answer <em>plain</em>';externalReply.dispatchEvent(new Event('input'));compareReply.click()`,
    )
  }
  assert.match(await ev('agentResult.innerText'), /<em>plain<\/em>/)
  assert.equal(await ev("agentResult.querySelector('em')===null && fit()"), true)
  await snap('answer')
  await ev("document.querySelector('.deskProviders button:last-child').click();askNow.click()")
  await wait(45)
  assert.equal(
    await ev("window.released && fit() && agentResult.textContent.includes('Local model')"),
    true,
  )
  assert.equal(await ev("agentResult.querySelectorAll('section small').length"), 2)
  await ev('askNow.click()')
  await wait(30)
  await ev('stopAgent.click()')
  await wait(30)
  assert.match(await ev('agentStatus.innerText'), /cancelled/)
  await ev('deskClose.click()')
  await wait(90)
  assert.equal(await ev('tick(15);deadline.innerText'), clock)
  assert.notEqual(await ev('tick(1500);deadline.innerText'), clock)
  console.log(
    'Passed · crew archive, challenge, NPC, evidence, clock, text replies, abort, ' +
      (local ? 'CLI' : 'paste'),
  )
}
