import assert from 'node:assert/strict'
export async function runSequence({ send, logs }) {
  const ev = async (expression) =>
    (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value
  const mode = () => ev('document.body.dataset.mode')
  for (let i = 0; i < 140 && (await mode()) === 'loading'; i++) await new Promise((r) => setTimeout(r, 200))
  await ev("document.querySelector('#start').click()")
  assert.equal(await mode(), 'play')
  for (const [key, selector, expected] of [
    ['KeyQ', '#scope', 'true'],
    ['KeyQ', '#scope', 'false'],
    ['KeyG', '#fps', 'Fast'],
    ['KeyG', '#fps', 'Ultra'],
    ['KeyG', '#fps', 'Auto'],
  ]) {
    await ev("window.dispatchEvent(new KeyboardEvent('keydown',{code:'" + key + "'}))")
    const text = await ev(
      "document.querySelector('" +
        selector +
        "').getAttribute('" +
        (key === 'KeyQ' ? 'aria-pressed' : 'aria-label') +
        "')",
    )
    assert.ok(text.includes(expected))
    assert.equal(await mode(), 'play')
  }
  for (
    let i = 0;
    i < 40 && !(await ev("/[0-9]+ FPS/.test(document.querySelector('#fps span').textContent)"));
    i++
  )
    await new Promise((r) => setTimeout(r, 200))
  assert.ok(await ev("/[0-9]+ FPS/.test(document.querySelector('#fps span').textContent)"))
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
