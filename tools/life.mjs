import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, output, logs }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, userGesture: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }
  const shot = async (name) => {
    writeFileSync(
      output.replace('.png', '-' + name + '.png'),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )
  }
  await ev(
    "window.press=(code,t='keydown')=>dispatchEvent(new KeyboardEvent(t,{code}));window.step=n=>{for(let i=0;i<n;i++)studio.simulate(.02)};studio.play();studio.at(1.7)",
  )
  console.log(await ev('[studio.city.staff.actors.map(a=>[a.id,a.x,a.z]),talk.innerText,studio.player]'))
  await shot('entry')
  await ev("press('KeyT');studio.at(2)")
  await shot('talk')
  assert.equal(await ev('document.body.dataset.mode'), 'dialogue')
  await ev(
    "panel.querySelector('.actions button').click();press('Escape');Object.assign(studio.player,{x:-8.84,z:-147,pitch:.42,yaw:Math.PI});studio.at(2.6)",
  )
  await shot('climb')
  await ev("press('KeyC');step(130);studio.at(5.22)")
  assert.equal(await ev('studio.climb.onDeck'), true)
  await shot('up')
  await ev(
    "Object.assign(studio.player,{yaw:-Math.PI/2,pitch:-.1});press('KeyW');step(70);press('KeyW','keyup');studio.at(7)",
  )
  await shot('relay')
  assert.equal(await ev('!studio.city.relay.visible'), true)
  await ev("press('KeyR');step(221);press('KeyR','keyup');studio.at(11.6)")
  console.log(await ev('[studio.player,studio.climb]'))
  assert.equal(await ev('studio.climb.onDeck||studio.climb.moving'), false)
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')))
}
