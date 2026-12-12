// Run with PGSimCity's Chrome driver on the development URL ?film&pg19.
import assert from 'node:assert/strict'
export async function runSequence({ send }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description)
    return r.result.value
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  for (let i = 0; i < 100 && !(await ev('!!window.studio')); i++) await sleep(160)
  await ev(`(()=>{
 const {city,player:p,simulate}=studio
 const key=(code,down=true)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
 const ticks=t=>{for(let i=0;i<Math.round(t*50);i++)simulate(.02)}
 const set=(x,z,yaw=Math.PI,pitch=-.16,floor=3.05)=>Object.assign(p,{x,z,yaw,pitch,floor,velocity:0,height:0})
 Object.assign(window,{city,p,set,key,ticks})
 studio.play()
 studio.at(1)
 })()`)
  const res = await ev(`(()=>{
 let results=[]
 const {swim}=studio
 const info=()=>[p.x,p.z,p.floor,p.floor+swim.eye,swim.wet,swim.submerged].map(x=>typeof x==='number'?+x.toFixed(2):x)
 function guide(){
 key('KeyR')
 let i=0
 const target=studio.shift.target
 while(Math.hypot(p.x-target.x,p.z-target.z)>3&&++i<2000)studio.simulate(.02)
 key('KeyR',false)
 return [i,...info()]
 }
 for(const [name,x,z,yaw,floor] of [['N',0,-109,Math.PI,0],['S',3.78,109,0,0],['E',119,26.075,Math.PI/2,.76],['W',-119,-11.175,-Math.PI/2,.76]]){
 swim.reset();set(x,z,yaw,-.1,floor)
 key('KeyW');key('ShiftLeft')
 let i=0
 while(!swim.wet&&i++<600)studio.simulate(.02)
 ticks(1.6);key('KeyW',false);key('ShiftLeft',false);ticks(.9)
 const surface=info()
 key('KeyC');ticks(1.5);key('KeyC',false)
 const dive=info()
 key('Space');ticks(1.2);key('Space',false)
 const up=info()
 const out=guide()
 results.push({name,surface,dive,up,out})
 }
 for(const x of [-44,-32,-13,0,13,31,44])for(const z of [-44,-31,0,31,44]){
 swim.reset();set(x,z,0,0,-2.09);ticks(.2)
 const out=guide()
 if(out[0]>=2000)results.push({stuck:[x,z],out})
 }
 return results})()`)

  for (const r of res) {
    assert.ok(!r.stuck, 'Guide stuck on the way out ' + JSON.stringify(r))
    assert.equal(r.surface[4], true, r.name + ' failed to reach water')
    assert.equal(r.surface[5], false)
    assert.equal(r.dive[5], true, r.name + ' dive')
    assert.ok(r.dive[3] < r.surface[3] - 0.5)
    assert.equal(r.up[5], false, r.name + ' ascent')
    assert.ok(r.out[0] < 2000 && !r.out[5], r.name + ' guided return')
  }
  assert.equal(res.length, 4)
  console.log(
    'Swam in from four causeways, dived, resurfaced and returned to the console. All 35 additional exits passed.',
  )
}
