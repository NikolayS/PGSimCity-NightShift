// Hold the loading cover before its first stage. The sign occupies this
// rectangle in the 1672 x 941 artwork. Include the glow in the safe area.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, output }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame=()=>0' })
  await send('Page.reload')
  await new Promise((r) => setTimeout(r, 400))
  await ev(
    "document.querySelector('#arrival picture img').decode().then(()=>document.fonts.ready).then(()=>true)",
  )
  const failures = []
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [390, 720],
    [412, 915],
    [430, 932],
    [768, 1024],
    [820, 1180],
    [1024, 1024],
    [980, 820],
    [940, 760],
    [1120, 820],
    [1366, 768],
    [1440, 900],
    [1600, 1000],
    [1920, 1080],
    [2560, 1080],
    [844, 390],
    [667, 375],
  ]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    const issues = await ev(`(()=>{
     const q=s=>document.querySelector(s)
     const rect=s=>q(s).getBoundingClientRect()
     const W=innerWidth,H=innerHeight
     const scale=Math.max(W/1672,H/941)
     const dx=Math.max(W/H<=1?Math.max((W-1672*scale)*.68,.06*W-.92*H):(W-1672*scale)*.66,-1672*scale)
     const dy=(H-941*scale)*.44
     const sign={left:dx+852*scale,right:dx+1016*scale,top:dy+338*scale,bottom:dy+383*scale}
     const overlap=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top
     const problems=[]
     for(const part of ['.service','.wordmark','.destination','#earlyPick']){
       const b=rect('#boarding '+part)
       if (overlap(b,sign))problems.push(part+' on sign')
       if (b.left<0||b.right>W+1||b.top<0||b.bottom>H||overlap(b,rect('.console')))problems.push(part+' clipped')
     }
     return problems
   })()`)
    if (issues.length) failures.push([width, height, issues])
    if (issues.length || [390, 768, 1440, 844].includes(width))
      writeFileSync(
        output.replace('.png', '-' + width + 'x' + height + '.png'),
        Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      )
  }
  console.log('Cover collisions', failures)
  assert.deepEqual(failures, [])
}
