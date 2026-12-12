// CDP_SEQUENCE for tools/shoot.mjs. Run one browser at a time with GPU acceleration.
// Measure rAF independently of the game meter, including a guided run and turn.
export async function runSequence({ send, logs, url }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails)
      throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }
  const profile = new URL(url).searchParams.get('bench')
  const phone = profile === 'phone'
  const slowdown = phone ? 4 : profile === 'laptop' ? 2 : 1
  // CPU throttling leaves the host GPU in place. Report it with the numbers.
  await send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  await send('Emulation.setDeviceMetricsOverride', {
    width: phone ? 390 : slowdown === 2 ? 1366 : 1512,
    height: phone ? 844 : slowdown === 2 ? 768 : 900,
    deviceScaleFactor: phone ? 3 : slowdown === 2 ? 1 : 2,
    mobile: phone,
  })
  if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  console.log('CPU slowdown', slowdown, 'x')
  await send('Page.reload')
  await new Promise((r) => setTimeout(r, 500))
  for (let i = 0; i < 120 && (await ev("document.body.dataset.mode!=='menu'")); i++)
    await new Promise((r) => setTimeout(r, 200))
  if (!(await ev("document.body?.dataset.mode==='menu' && !!document.querySelector('#world canvas')")))
    throw Error('Game did not load ' + logs.slice(-6).join(' '))
  const result = await ev(`(async ()=>{
  const c=document.querySelector('#world canvas'),gl=c.getContext('webgl2')
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'
  const key=(code,down)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
  const runs=[]
  async function sample(name,duration){
    const frame=()=>new Promise(r=>requestAnimationFrame(r))
    const times=[],start=await frame()
    let prev=start
    while(prev-start<duration){
      const t=await frame()
      times.push(t-prev)
      prev=t
    }
    times.sort((a,b)=>a-b)
    runs.push({name,fps:Math.round(times.length*10000/(prev-start))/10,p95ms:Math.round(times[Math.floor(times.length*.95)]),width:c.width,height:c.height,meter:document.querySelector('#fps span')?.textContent})
  }
  document.getElementById('start').click()
  await sample('startup',3000)
  await sample('street',5000)
  key('KeyR',true)
  await sample('approach',2000)
  key('KeyR',false)
  key('ArrowLeft',true)
  await sample('turn',4200)
  key('ArrowLeft',false)
  await sample('settled',4000)
  return {gpu,runs}
 })()`)
  console.log(result.gpu)
  console.table(result.runs)
}
