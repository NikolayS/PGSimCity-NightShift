/// <reference types="vite/client" />
import steps from './steps.mp3?url'
import { ShoeLibrary, type Motion, type Bank } from './footing'

// Fetch independently of the main bundle. Decoding starts on audio unlock.
// Never queue missed steps for replay after the player has stopped.
let request: Promise<ArrayBuffer | undefined> | undefined
export function preloadShoes() {
  return (request ??= fetch(steps)
    .then((response) => {
      if (!response.ok) throw Error('Footsteps unavailable')
      return response.arrayBuffer()
    })
    .catch(() => {
      request = undefined
      return undefined
    }))
}

export function shoes(ctx: AudioContext) {
  let bank: AudioBuffer | undefined
  let retry = 0
  async function load() {
    retry = Infinity
    try {
      const bytes = await preloadShoes()
      if (bytes) bank = await ctx.decodeAudioData(bytes)
    } catch {
      // An interrupted download can recover without refreshing the game.
    } finally {
      request = undefined
      retry = ctx.currentTime + 12
    }
  }
  void load()
  const takes = new ShoeLibrary()
  return (out: GainNode, group: Bank, motion: Motion, volume = 1, delay = 0) => {
    if (!bank) {
      if (ctx.currentTime >= retry) void load()
      return
    }
    const hit = takes.contact(group, motion)
    const src = ctx.createBufferSource(),
      gain = ctx.createGain()
    src.buffer = bank
    src.playbackRate.value = hit.rate
    gain.gain.value = volume * hit.weight
    src.connect(gain).connect(out)
    src.onended = () => {
      src.disconnect()
      gain.disconnect()
    }
    src.start(ctx.currentTime + delay, hit.offset, hit.duration)
  }
}
