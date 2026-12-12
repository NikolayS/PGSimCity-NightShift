import assert from 'node:assert/strict'
export async function runSequence({ send, logs, url }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  const wait = (t) => new Promise((resolve) => setTimeout(resolve, t))
  const ready = async () => {
    await wait(300)
    for (let i = 0; i < 320; i++) {
      if (await ev("document.body.dataset.mode==='menu'")) return
      await wait(200)
    }
    throw Error('Not loaded')
  }
  const touch = async (id) => {
    const p = await ev(
      `(()=>{let r=document.getElementById('${id}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
    )
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await wait(425)
  }
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source:
      'window.AudioContext=class extends window.AudioContext{constructor(...args){super(...args);window.testSound=this}}',
  })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await send('Page.reload')
  await ready()
  assert.equal(
    await ev("sound.getAttribute('aria-label')"),
    url.includes('/street/') || (await ev("testSound.state==='running'")) ? 'Mute audio' : 'Enable sound',
  )
  if (!url.includes('/street/')) {
    await touch('watch')
    for (let j = 0; j < 160 && !(await ev('document.querySelector("video")?.currentTime>.1')); j++)
      await wait(250)
    const result = await ev(
      "(()=>{const v=document.querySelector('video');return [v.muted,v.volume,v.paused,v.currentTime,v.videoWidth,v.duration]})()",
    )
    console.log('Trailer', result)
    assert.ok(await ev("panel.querySelector('.screeningStatus').hidden"))
    assert.deepEqual(result.slice(0, 3), [false, 1, false])
    assert.ok(result[3] > 0.1 && result[4] === 1920)
    assert.ok(Math.abs(result[5] - 54) < 0.1, 'Expected the Patch Graveyard cut')
    await ev("panel.querySelector('button').click()")
  }
  await send('Page.reload')
  await ready()
  await touch('start')
  assert.equal(await ev('testSound.state'), 'running')
  console.log('Touch sound running')
  await touch('sound')
  assert.equal(await ev("sound.getAttribute('aria-label')"), 'Turn on audio')
  if (!url.includes('/street/')) {
    await ev('testSound.suspend()')
    await ev('testSound.dispatchEvent(new Event("error"))')
    await wait(500)
    assert.equal(await ev('testSound.state'), 'suspended')
  }
  await touch('sound')
  assert.equal(await ev("sound.getAttribute('aria-label')"), 'Mute audio')
  if (!url.includes('/street/')) {
    await touch('talk')
    assert.equal(await ev('document.body.dataset.mode'), 'dialogue')
    const checkPlaying = async () => {
      for (let i = 0; i < 120; i++) {
        if (
          await ev(
            "document.querySelector('#replay')?.innerText.includes('↻')&&+document.querySelector('#level').style.transform.match(/[.0-9]+/)[0]>.06",
          )
        )
          return
        await wait(50)
      }
      throw Error('Did not hear ' + (await ev('[testSound.state, testSound.currentTime, panel.innerText]')))
    }
    await checkPlaying()
    console.log('Playing', await ev('heading.innerText'))
    await touch('spoken')
    assert.equal(await ev('replay.disabled'), true)
    assert.equal(await ev("sound.getAttribute('aria-label')"), 'Mute audio')
    await touch('spoken')
    await checkPlaying()
    await ev("panel.querySelectorAll('.actions button')[2].click()")
    await checkPlaying()
    assert.equal(await ev('heading.textContent'), 'Uma')
    assert.match(await ev('panel.innerText'), /empty disk/)
    await ev("panel.querySelectorAll('.actions button')[1].click()")
    assert.match(await ev('panel.innerText'), /wave back/)
    await ev("panel.querySelector('.actions button').click()")
    assert.match(await ev('panel.innerText'), /Yellow scarf/)
    await ev("document.getElementById('dispatch').click();panel.querySelector('.actions button').click()")
    await checkPlaying()
    assert.match(await ev('panel.querySelector("p").textContent'), /system ID/)
    await ev('testSound.suspend()')
    assert.equal(await ev('testSound.state'), 'suspended')
    await touch('replay')
    assert.equal(await ev('testSound.state'), 'running')
    await checkPlaying()
    console.log('Replay resumed an interrupted audio context')
    const before = await ev('testSound.currentTime')
    await ev('testSound.suspend()')
    await ev('testSound.dispatchEvent(new Event("error"))')
    for (let i = 0; i < 60 && (await ev('testSound.currentTime')) < before + 0.2; i++) await wait(100)
    assert.ok((await ev('testSound.currentTime')) >= before + 0.2)
    console.log('Audio clock resumed after a simulated device error. Mute respected.')
    await ev("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}))")
    assert.equal(await ev('replay.disabled'), true)
    await ev("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM'}))")
    await checkPlaying()
    await ev(
      "panel.querySelector('.actions button').click();dispatchEvent(new KeyboardEvent('keydown',{code:'KeyT'}))",
    )
    assert.equal(await ev('document.body.dataset.mode'), 'play')
    await touch('talk')
    await checkPlaying()
    assert.match(await ev('panel.querySelector("p").textContent'), /two of us waving/)
    await ev("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyT'}))")
    await touch('talk')
    await checkPlaying()
    assert.match(await ev('panel.querySelector("p").textContent'), /gold ladders/)
    await ev("dispatchEvent(new KeyboardEvent('keydown',{code:'KeyV'}))")
    await send('Page.reload')
    await ready()
    await touch('start')
    await touch('talk')
    assert.equal(await ev("spoken.getAttribute('aria-pressed')"), 'false')
    await ev('testSound.suspend()')
    await touch('spoken')
    assert.equal(await ev('testSound.state'), 'running')
    await checkPlaying()
    await ev("panel.querySelectorAll('.actions button')[3].click()")
    await checkPlaying()
    assert.match(await ev('panel.querySelector("p").textContent'), /serial number/)
    assert.ok(await ev('panel.scrollWidth<=panel.clientWidth+1'))
    await ev(
      "[...panel.querySelectorAll('.actions button')].find(b=>b.textContent.startsWith('Radio ·')).click()",
    )
    assert.equal(await ev('document.body.dataset.mode'), 'play')
    assert.ok(
      await ev('performance.getEntriesByType("resource").filter(r=>r.name.includes("/voices/")).length<8'),
    )
    const nextBeat = async (key) => {
      for (let i = 0; i < 120; i++) {
        if ((await ev('brief.dataset.radio')) === key) return
        await wait(100)
      }
      throw Error('Missed ' + key + ' at ' + (await ev('brief.innerText')))
    }
    for (let i = 0; i < 4; i++) await nextBeat('fm-0-8-' + i)
    const tap = (code) =>
      ev(
        'dispatchEvent(new KeyboardEvent("keydown",{code:"Key"+' +
          JSON.stringify(code) +
          '}));dispatchEvent(new KeyboardEvent("keyup",{code:"Key"+' +
          JSON.stringify(code) +
          '}))',
      )
    await tap('J')
    assert.equal(await ev('brief.dataset.radio'), undefined)
    await tap('V')
    await tap('J')
    await nextBeat('fm-1-2-0')
    await nextBeat('fm-1-2-1')
    await tap('P')
    assert.equal(await ev('brief.dataset.radio'), undefined)
    await ev("[...panel.querySelectorAll('button')].find(b=>b.textContent.includes('Crew radio')).click()")
    await nextBeat('fm-2-4-0')
    await tap('T')
    await wait(400)
    assert.equal(await ev('brief.dataset.radio'), undefined)
    assert.equal(await ev('document.body.dataset.mode'), 'dialogue')
    console.log(
      'Street observation, four-beat radio conversation, text-only, interruption and pause menu passed',
    )
    console.log('Voice activity, replay, overlapping responses, separate mute and return visits passed.')
  }
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')))
}
