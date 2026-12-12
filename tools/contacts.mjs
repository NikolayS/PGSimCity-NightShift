import assert from 'node:assert/strict'
// Chrome sequence for the development scene (?film&pg19).
export async function runSequence({ send, logs }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception.description)
    return r.result.value
  }
  for (let i = 0; i < 80 && !(await ev('!!window.studio')); i++)
    await new Promise((r) => setTimeout(r, 160))
  const result = await ev(`(()=>{
 const {city,player:p,simulate}=studio, {actors,positions}=city.staff, camera=city.camera.position
 const key=(code,down=true)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
 const reset=(x,z)=>Object.assign(p,{x,z,floor:city.floor(x,z),height:0,velocity:0,yaw:Math.PI})
 studio.play()
 studio.at(1)
 const close=[]
 const patrol=actors.findIndex(a=>a.dz && a.z < -160)
 for(const i of [0,1,patrol]){
   const a=positions[i],side=i===1?-1:1
   reset(a.x, a.z-2*side)
   p.yaw=side===1?Math.PI:0
   key('KeyW');key('ShiftLeft');key('Space')
   for(let n=0;n<70;n++) simulate(.02)
   key('KeyW',false);key('ShiftLeft',false);key('Space',false)
   close.push([i,(a.z-p.z)*side,city.staff.nearest(p)])
 }
 const a=actors[patrol]
 a.phase=0
 a.body.position.set(a.x,a.y,a.z)
 reset(a.x,a.z+2)
 camera.set(p.x,p.floor+1.7,p.z)
 let gap=Infinity
 for(let n=0;n<160;n++){
   city.staff.update(1+.02*n,camera,0,false)
   gap=Math.min(gap,Math.hypot(p.x-a.body.position.x,p.z-a.body.position.z))
 }
 const failed=[]
 let clock=4.2
 const routes=[[[0,0],[0,1],[1,0],[1,1],[2,0],[2,1],[3,0],[3,1],[4,0],[4,1]],[[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]]]
 for(const [i,stops] of routes.entries()){
   reset(0,-172)
   key('KeyR')
   for(const [job,phase] of stops){
     const shift=i?studio.lab(job):studio.study(job)
     shift.phase=phase
     const q=shift.target
     let n=0
     while((Math.hypot(p.x-q.x,p.z-q.z)>3 || Math.abs(p.floor-city.stations[shift.targetId].group.position.y)>=1.4) && n++<4800){
       simulate(.02)
       if(n%4===0){
         camera.set(p.x,p.floor+p.height+1.7,p.z)
         city.staff.update(clock+=.08,camera,shift.targetId,false)
       }
     }
     if(n>=4800){failed.push([i,job,phase,p.x,p.z,city.nav.route(p,shift.targetId,3)]);break}
   }
   key('KeyR',false)
 }
 // Reach storage without the route guide. C should board only at the
 // landing. Then follow the alternate route up the original switchback.
 reset(40,-108)
 const test=studio.study(4)
 studio.play()
 key('KeyC');key('KeyC',false)
 for(let n=0;n<380;n++)simulate(.02)
 const landed=[p.x,p.floor,p.z]
 key('KeyR')
 for(let n=0;n<360;n++)simulate(.02)
 key('KeyR',false)
 const arrived=Math.hypot(p.x-test.target.x,p.z-test.target.z)<=3&&p.floor===-52
 test.phase=1
 studio.play()
 key('KeyL');key('KeyL',false);key('KeyR')
 let climbed=false,rode=false
 for(let n=0;n<2900;n++){
  simulate(.02)
  if(p.x>70&&p.x<86&&p.floor<-15&&p.floor>-35)climbed=true
  if(studio.lift.moving)rode=true
 }
 key('KeyR',false)
 const returned=Math.hypot(p.x-test.target.x,p.z-test.target.z)<=3&&Math.abs(p.floor)<1
 return {close,gap,failed,patrol,landed,arrived,climbed,rode,returned}
 })()`)
  console.log(JSON.stringify(result))
  for (const [i, gap, nearest] of result.close) {
    assert.ok(gap >= 0.749 && gap < 0.76, 'Cannot pass through actor ' + i)
    if (i !== result.patrol) assert.equal(nearest, i)
  }
  assert.ok(result.gap >= 0.75, 'Patrol must stop short of the player')
  assert.deepEqual(result.failed, [])
  assert.deepEqual(result.landed, [39, -52, -83])
  assert.ok(result.arrived && result.climbed && !result.rode && result.returned)
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')))
}
