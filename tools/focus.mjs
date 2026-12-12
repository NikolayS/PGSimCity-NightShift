import assert from 'node:assert/strict'
export async function runSequence({ send, logs }) {
  const ev = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value
  const mode = () => ev('document.body.dataset.mode')
  for (let i = 0; i < 140 && (await mode()) === 'loading'; i++) await new Promise((r) => setTimeout(r, 200))
  await ev("document.querySelector('#start').click()")
  assert.equal(await mode(), 'play')
  await ev("window.dispatchEvent(new Event('blur'))")
  assert.equal(await mode(), 'play', 'losing focus must not interrupt a shift')
  await ev("document.dispatchEvent(new Event('visibilitychange'))")
  assert.equal(await mode(), 'play', 'returning to a tab must not open the pause menu')
  await ev("document.dispatchEvent(new Event('pointerlockchange'))")
  assert.equal(await mode(), 'play')
  for (const [key, expected] of [
    ['Escape', 'play'],
    ['KeyP', 'pause'],
    ['KeyP', 'play'],
  ]) {
    await ev("window.dispatchEvent(new KeyboardEvent('keydown',{code:'" + key + "'}))")
    assert.equal(await mode(), expected)
  }
  assert.ok(!logs.some((l) => l.includes('[EXCEPTION]')))
  console.log('Focus, pointer capture, Escape, intentional pause and resume passed')
}
