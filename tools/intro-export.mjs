// Run against the local Vite development server with the Chrome driver.
// The optional standalone recording is the same Web Audio score as the game.
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
export async function runSequence({ send }) {
  const result = await send('Runtime.evaluate', {
    awaitPromise: true,
    returnByValue: true,
    expression: `
 (async()=>{
   const {introScore} = await import('/src/introScore.ts')
   const ctx = new OfflineAudioContext(1,60*48000,48000)
   const master = ctx.createGain()
   master.connect(ctx.destination)
   const score = introScore(ctx,master)
   // Restate the opening motif once to resolve the last dominant chord.
   for(let i=0;i<=16;i++)score.bar(i,i*score.seconds)
   master.gain.setValueAtTime(1,56)
   master.gain.linearRampToValueAtTime(0,59.98)
   const out = await ctx.startRendering()
   let bytes=''
   for(const sample of out.getChannelData(0)){
     if(!Number.isFinite(sample)||Math.abs(sample)>=1)throw Error('Clipped sample')
     const n=Math.round(sample*32767)
     bytes+=String.fromCharCode(n&255,(n>>8)&255)
   }
   return btoa(bytes)
 })()
 `,
  })
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description)
  const track = execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      's16le',
      '-ar',
      '48000',
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-metadata',
      'title=Night Express',
      '-metadata',
      'artist=PGSimCity Night Shift',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '112k',
      '-f',
      'mp3',
      'pipe:1',
    ],
    { input: Buffer.from(result.result.value, 'base64'), maxBuffer: 2000000 },
  )
  writeFileSync('public/night-express.mp3', track)
}
