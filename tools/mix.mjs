// Measure only this game's Web Audio nodes, before the device volume control.
// The first destination connection is the city bus. Voices have their own channel.
import assert from 'node:assert/strict'
import library from '../src/footfalls.json' with { type: 'json' }
export async function runSequence({ send, logs }) {
  const ev = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception.description)
    return result.result.value
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    const connect=AudioNode.prototype.connect
    window.taps=[]
    window.stereoDelta=-150
    window.events=[]
    const playSample=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      events.push({time:this.context.currentTime,loop:this.loop,length:this.buffer?.duration,offset:args[1]})
      return playSample.apply(this,args)
    }
    AudioNode.prototype.connect=function(...args){
      if(args[0]===this.context.destination){
        const meter=this.context.createAnalyser()
        meter.fftSize=2048
        connect.call(this,meter)
        taps.push(meter)
        // Mix through a stereo speaker node as at the destination, then
        // subtract R from L. A centred signal cancels sample for sample.
        if(!window.stereo){
          const ctx=this.context
          window.stereo=ctx.createGain()
          stereo.channelCountMode='explicit'
          stereo.channelCount=2
          const split=ctx.createChannelSplitter(2),inverse=ctx.createGain()
          inverse.gain.value=-1
          window.delta=ctx.createAnalyser()
          stereo.connect(split)
          split.connect(delta,0)
          split.connect(inverse,1)
          inverse.connect(delta)
        }
        connect.call(this,stereo)
      }
      return connect.apply(this,args)
    }
    const samples=new Float32Array(2048)
    function rms(meter) {
      if(!meter)return -150
      meter.getFloatTimeDomainData(samples)
      let power=0
      for(const v of samples)power+=v*v
      return Math.round(10*Math.log10(1e-15+power/samples.length))
    }
    window.measure=async function(ms) {
      const city=[],speech=[]
      const end=performance.now()+ms
      do {
        city.push(rms(taps[0]))
        speech.push(rms(taps[1]))
        stereoDelta=Math.max(stereoDelta,rms(window.delta))
        await new Promise(r=>setTimeout(r,17))
      }while(performance.now()<end)
      city.sort((a,b)=>a-b)
      return {median:city[city.length>>1],effect:Math.max(...city),voice:Math.max(...speech)}
    }
  `,
  })
  await send('Page.reload')
  for (
    let i = 0;
    i < 520 &&
    !(await ev("window.taps && document.body?.dataset.mode==='menu'&&!document.querySelector('#arrival')"));
    i++
  )
    await wait(125)
  assert.equal(await ev('document.body?.dataset.mode'), 'menu', 'City did not finish loading')
  assert.equal(await ev("!!document.getElementById('arrival')"), false, 'Loading overlay still active')
  const { x, y } = await ev(
    '(()=>{const b=start.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}})()',
  )
  for (const type of ['mousePressed', 'mouseReleased'])
    await send('Input.dispatchMouseEvent', { type, button: 'left', x, y, clickCount: 1 })
  await wait(180)
  assert.equal(await ev('document.body.dataset.mode'), 'play', 'Start click did not reach gameplay')
  const key = async (k, down = true) =>
    send('Input.dispatchKeyEvent', {
      type: down ? 'keyDown' : 'keyUp',
      key: k,
      code: 'Key' + k.toUpperCase(),
    })
  const tap = async (k) => {
    await key(k)
    await key(k, false)
  }
  for (let i = 0; i < 220 && !(await ev('taps.length>1 && taps[0].context.currentTime>.35')); i++)
    await wait(100)
  assert.ok(await ev('taps.length>1'), 'Opening radio clip did not start')
  const distance = await ev('parseInt(meters.innerText)')
  const idle = await ev('measure(660)')
  const beginRun = await ev('events.length')
  await key('r')
  const running = await ev('measure(1350)')
  await key('r', false)
  // Check individual shoe takes in the actual mix, excluding passing crew.
  const slots = Object.values(library.banks).reduce((sum, [, count]) => sum + count, 0)
  const runningTakes = (await ev('events.slice(' + beginRun + ')'))
    .filter((e) => Math.abs(e.length - slots * library.slot) < 0.1)
    .map((e) => Math.round(e.offset / library.slot))
    .filter((i) => i >= library.banks.crew[1])
  console.log('Shoe takes on the station approach', runningTakes)
  assert.ok(new Set(runningTakes).size >= 2, 'Running repeated the same shoe')
  assert.ok(
    runningTakes.every((take, i) => !i || take !== runningTakes[i - 1]),
    'Consecutive shoe repeat',
  )
  assert.ok((await ev('parseInt(meters.innerText)')) < distance, 'Runner did not move')
  await tap('v')
  await wait(300)
  const noVoice = await ev('measure(640)')
  await tap('q')
  const alert = await ev('measure(400)')
  await tap('m')
  await wait(320)
  const silent = await ev('measure(300)')
  await tap('m')
  await wait(600)
  const resumed = await ev('measure(600)')
  console.table({ idle, running, noVoice, alert, silent, resumed })
  assert.ok(running.voice > -37, 'Dispatch must play while running')
  assert.ok(
    running.effect > -34 && running.effect < -21 && running.effect > idle.median + 4,
    'Audible steps during speech',
  )
  assert.ok(noVoice.voice < -72, 'Text-only silences dispatch')
  assert.ok(alert.effect > -30, 'Traffic scope chime')
  assert.ok(silent.effect < -72 && silent.voice < -72, 'Master mute')
  assert.ok(await ev('events.some(e=>e.length>90 && e.offset>0)'), 'No location cues played')
  await tap('p')
  await ev('audioLayers.children[0].click(); audioLayers.children[1].click()')
  await tap('p')
  await wait(700)
  await key('s')
  const quiet = await ev('measure(950)')
  await key('s', false)
  assert.ok(quiet.effect < -72, 'Both ambient and walking sound are disabled')
  await tap('p')
  await ev('audioLayers.children[0].click()')
  await tap('p')
  await key('w')
  const stepsOnly = await ev('measure(1250)')
  await key('w', false)
  console.log({ quiet, stepsOnly })
  const difference = await ev('stereoDelta')
  console.log('L minus R, maximum RMS dBFS', difference)
  assert.ok(difference < -95, 'Game audio must stay centred during play')
  assert.ok(stepsOnly.effect > -34 && stepsOnly.effect < -21, 'Soft steps with ambience disabled')
  await tap('p')
  await ev('audioLayers.children[0].click(); audioLayers.children[1].click()')
  await tap('p')
  const isolated = await ev(`(async()=>{
    let peak=-150, quiet=0, longest=0
    const end=performance.now()+24000
    while(performance.now()<end && (peak < -53 || longest<5)){
      const {effect}=await measure(160)
      if(effect < -90)quiet++
      else quiet=0
      longest=Math.max(quiet,longest)
      peak=Math.max(peak,effect)
    }
    return {peak,longest,locations:events.filter(e=>e.length>90).map(e=>e.offset)}
  })()`)
  console.log('Isolated locations', isolated)
  assert.ok(isolated.peak > -53 && isolated.longest >= 5, 'Expect both local sound and real gaps')
  assert.ok(await ev('events.every(e=>!e.loop) && stereoDelta < -95'), 'No loops or panning')
  await tap('p')
  await wait(450)
  assert.ok((await ev('measure(500)')).effect < -90, 'Pause silences district effects')
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')))
}
