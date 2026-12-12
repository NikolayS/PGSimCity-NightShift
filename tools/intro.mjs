// Exercise the loading score before the city bundle arrives. Measure this
// page's Web Audio signal without touching the machine's output volume.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

export async function runSequence({ send, output, logs }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  async function until(expression) {
    for (let i = 0; i < 350; i++) {
      if (await ev(expression)) return
      await wait(100)
    }
    throw Error(expression + ' ' + (await ev('document.body.innerText')))
  }
  async function click(id) {
    const p = await ev(
      `(()=>{const b=document.getElementById('${id}').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`,
    )
    for (const type of ['mousePressed', 'mouseReleased'])
      await send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 })
  }
  async function mute() {
    for (const type of ['keyDown', 'keyUp'])
      await send('Input.dispatchKeyEvent', { type, key: 'm', code: 'KeyM' })
  }
  async function snap(name) {
    writeFileSync(
      output.replace('.png', '-' + name + '.png'),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )
  }
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
 window.devices=0
 window.AudioContext=class extends window.AudioContext{constructor(...args){super(...args);window.device=this;devices++}}
 const connect=AudioNode.prototype.connect
 window.meters=[]
 AudioNode.prototype.connect=function(...args){
   if(args[0]===this.context.destination){
    const meter=this.context.createAnalyser()
    connect.call(this,meter)
    meters.push(meter)
   }
   return connect.apply(this,args)
 }
 window.rms=(index=0)=>{
   if(!meters[index])return 0
   const data=new Float32Array(2048)
   meters[index].getFloatTimeDomainData(data)
   return Math.sqrt(data.reduce((sum,v)=>sum+v*v,0)/data.length)
 }
 `,
  })
  await send('Network.setCacheDisabled', { cacheDisabled: true })
  async function load(phone) {
    if (phone)
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      })
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 90,
      downloadThroughput: 485000,
      uploadThroughput: 580000,
    })
    await ev('window.outgoing=true')
    await send('Page.reload')
    await wait(250)
    await until(
      "!window.outgoing&&document.getElementById('intro')?.offsetWidth>0 && document.querySelector('#arrival img.ready')",
    )
    const autoplay = await ev("device.state==='running'")
    console.log(
      'Initial state',
      await ev("[device.state,intro.getAttribute('aria-label'),document.body.dataset.mode]"),
    )
    assert.ok(
      await ev(
        'intro.getBoundingClientRect().left>document.querySelector(".signature").getBoundingClientRect().right',
      ),
    )
    assert.equal(await ev("intro.getAttribute('aria-label')"), autoplay ? 'Mute audio' : 'Enable sound')
    assert.ok(await ev("intro.querySelector('svg [data-wave]')!==null"))
    assert.equal(await ev('!!intro.innerText.trim()'), !autoplay)
    if (!autoplay) {
      await snap(phone ? 'phone' : 'suspended')
      if (phone) await mute()
      else await click('intro')
    }
    await until("device.state==='running' && rms()>.009")
    console.log('Audible at', await ev('[activity.textContent,device.currentTime,rms()]'))
    assert.equal(await ev('document.body.dataset.mode'), 'loading')
    await snap(phone ? 'mobile' : 'music')
  }
  async function finish() {
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    })
    await until("document.body?.dataset.mode==='menu'&&!document.getElementById('arrival')")
  }
  await load(false)
  await click('intro')
  await until("intro.getAttribute('aria-label')==='Turn on audio'&&rms()<.00001")
  await mute()
  await until("intro.getAttribute('aria-label')==='Mute audio'&&rms()>.004")
  await finish()
  await until('device.currentTime > 5 && rms()>.003')
  await click('choose')
  await until("document.body.dataset.mode==='missions' && rms()>.003")
  await click('closeBoard')
  await until("document.body.dataset.mode==='menu' && rms()>.003")
  console.log('Music continued through the title and mission board')
  await click('start')
  await until("document.body.dataset.mode==='play'&&rms(2)>.002")
  assert.equal(await ev('devices'), 1)
  await until('rms()===0')
  console.log('Music faded before dispatch. One audio device.')
  await load(true)
  await mute()
  await until("intro.getAttribute('aria-label')==='Turn on audio'&&rms()<.00001")
  await finish()
  assert.equal(await ev("sound.getAttribute('aria-label')"), 'Turn on audio')
  await click('start')
  assert.equal(await ev('document.body.dataset.mode'), 'play')
  assert.equal(await ev('rms()'), 0)
  await click('sound')
  await until("sound.getAttribute('aria-label')==='Mute audio'&&rms(1)>.0001")
  assert.equal(await ev('devices'), 1)
  console.log('Master mute survived loading. City audio restored.')
  assert.ok(
    await ev("!performance.getEntriesByType('resource').some(x=>x.name.includes('night-express.mp3'))"),
  )
  // A fast load can reach the title before the first gesture.
  await send('Network.setCacheDisabled', { cacheDisabled: false })
  const freshTitle = async () => {
    await ev('window.outgoing=true')
    await send('Page.reload')
    await wait(170)
    await until(
      "!window.outgoing&&document.body?.dataset.mode==='menu'&&!document.getElementById('arrival')",
    )
  }
  await freshTitle()
  console.log('Quick load', await ev("[device.state, sound.getAttribute('aria-label'),rms()]"))
  await snap('title')
  const waiting = await ev("device.state !== 'running'")
  assert.equal(await ev("sound.getAttribute('aria-label')"), waiting ? 'Enable sound' : 'Mute audio')
  assert.ok(
    await ev(
      "sound.querySelector('svg').getBoundingClientRect().width>0 && sound.classList.contains('blocked')===!!sound.innerText.trim()",
    ),
  )
  if (waiting) {
    await click('sound')
    await until("sound.getAttribute('aria-label')==='Mute audio' && meters.some((_,i)=>rms(i)>.003)")
    console.log('First speaker press enabled the suspended title score')
  }
  await click('sound')
  await until("sound.getAttribute('aria-label')==='Turn on audio' && meters.every((_,i)=>rms(i)<.00001)")
  await snap('muted')
  await click('sound')
  await wait(950)
  await until(
    "device.state==='running' && sound.getAttribute('aria-label')==='Mute audio' && meters.some((_,i)=>rms(i)>.003)",
  )
  const music = await ev('meters.findIndex((_,i)=>rms(i)>.001)')
  assert.ok(music >= 0)
  await click('start')
  await until("document.body.dataset.mode==='play' && rms(2)>.002")
  await until('rms(' + music + ')===0')
  assert.equal(await ev('devices'), 1)
  await freshTitle()
  await click('choose')
  await until("document.body.dataset.mode==='missions' && meters.some((_,i)=>rms(i)>.003)")
  await wait(950)
  await until('meters.some((_,i)=>rms(i)>.003)')
  console.log('First gesture on Choose mission', await ev('[device.state,meters.map((_,i)=>rms(i))]'))
  await click('closeBoard')
  await click('watch')
  await until("document.querySelector('video')?.currentTime>.1 && meters.every((_,i)=>rms(i)===0)")
  assert.equal(await ev("document.querySelector('video').muted"), false)
  console.log('No intro under the trailer')
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')), logs.join('\n'))
}
