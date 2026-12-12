import { cast, script } from '../dialogue'
import { audible, spoken, voice, prepareVoice, stopVoice } from '../sound'
import { guests, Programme, type Show, caseKey, type Reaction } from './index'
import type { Campaign } from '../dialogue'

const voices = [...cast, ...guests]
export function station(caption: HTMLElement) {
  const key = 'nightshift.radio.v1'
  let saved: string | undefined
  try {
    saved = localStorage.getItem(key) ?? undefined
  } catch {}
  const programme = new Programme(saved)
  let current: Show | undefined
  let timer: number | undefined
  function off() {
    if (!current) return
    current = undefined
    clearTimeout(timer)
    stopVoice()
    delete caption.dataset.radio
    caption.hidden = true
  }
  function beat(show: Show, i: number) {
    if (show !== current) return
    const key = show.clips[i]
    if (!key) return off()
    const { actor, text } = script[key]
    const heading = document.createElement('small')
    heading.textContent = voices[actor][0] + ' · ' + show.title + '  /  ' + (i + 1) + ' of 4'
    caption.replaceChildren(heading, document.createTextNode(text))
    caption.dataset.radio = key
    caption.hidden = false
    function advance(ms: number) {
      clearTimeout(timer)
      timer = window.setTimeout(() => beat(show, i + 1), ms)
    }
    const reading = Math.max(2450, text.length * 60)
    if (!spoken || !audible) return advance(reading)
    // Keep captions moving when audio is unavailable or the request stalls.
    advance(reading + 5500)
    void voice(key, true, (state) => {
      if (current !== show) return
      if (state === 'Playing' && show.clips[i + 1]) prepareVoice(show.clips[i + 1])
      if (state === 'Replay') advance(i === 3 ? 850 : 320)
      if (state === 'Retry') advance(reading)
    })
  }
  return {
    off,
    get active() {
      return !!current
    },
    preview(host?: number) {
      return programme.peek(host).title
    },
    play(host?: number) {
      off()
      current = programme.tune(host)
      try {
        localStorage.setItem(key, programme.save())
      } catch {}
      beat(current, 0)
    },
  }
}

export function crewNote(
  panel: HTMLElement,
  route: Campaign,
  index: number,
  event: Reaction,
  heard: Set<string>,
) {
  const key = caseKey(route, index, event)
  const { actor, text } = script[key]
  const note = document.createElement('div')
  note.className = 'crewNote'
  note.dataset.clip = key
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = '▶ ' + voices[actor][0]
  button.title = 'Play voice message'
  button.onclick = () => {
    if (spoken && audible) void voice(key, true)
  }
  note.append(button, document.createTextNode(text))
  const hint = event === 'easy' || event === 'hard'
  if (hint) panel.querySelector('.fieldNotes')?.append(note)
  else {
    const anchor = panel.querySelector('.note') ?? panel.querySelector('h2')!
    anchor.after(note)
    if (!heard.has(key) && spoken && audible) void voice(key, true)
    heard.add(key)
  }
  button.disabled = !spoken || !audible
}
