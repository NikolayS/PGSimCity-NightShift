import assert from 'node:assert/strict'
export async function runSequence({ send, logs, url }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  const wait = (t) => new Promise((resolve) => setTimeout(resolve, t))
  const ready = async () => {
    await wait(300)
    for (let i = 0; i < 70; i++) {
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
  assert.equal(await ev("sound.getAttribute('aria-label')"), 'Mute audio')
  if (!url.includes('/street/')) {
    await touch('watch')
    for (let j = 0; j < 45 && !(await ev('document.querySelector("video")?.currentTime>.1')); j++)
      await wait(250)
    const result = await ev(
      "(()=>{const v=document.querySelector('video');return [v.muted,v.volume,v.paused,v.currentTime,v.videoWidth]})()",
    )
    console.log('Trailer', result)
    assert.deepEqual(result.slice(0, 3), [false, 1, false])
    assert.ok(result[3] > 0.1 && result[4] === 1920)
    await ev("panel.querySelector('button').click()")
  }
  await send('Page.reload')
  await ready()
  await touch('start')
  assert.equal(await ev('testSound.state'), 'running')
  console.log('Touch sound running')
  await touch('sound')
  assert.equal(await ev("sound.getAttribute('aria-label')"), 'Turn on audio')
  await touch('sound')
  assert.equal(await ev("sound.getAttribute('aria-label')"), 'Mute audio')
  if (!url.includes('/street/')) {
    await touch('talk')
    assert.equal(await ev('document.body.dataset.mode'), 'dialogue')
    console.log('Crew', await ev('[heading.innerText,window.speechSynthesis?.getVoices().length]'))
  }
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')))
}
