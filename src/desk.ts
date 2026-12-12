import { availability, cliReply, localReply, withCLI, type Availability } from './agents'
import { buildPrompt, providers, type Brief } from './consult'
import './desk.css'

// Use only the visible exercise. Never serialize a Run (it contains the answer
// key, future stages, and model internals) or copy the surrounding page.
export function consoleEvidence(panel: HTMLElement) {
  const instrument = panel.querySelector<HTMLElement>('#recovery')
  if (!instrument)
    return [
      ...panel.querySelectorAll<HTMLElement>(':scope > pre,:scope > p,:scope > .option,#bench,#result'),
    ]
      .map((e) => e.innerText)
      .join('\n')
  const copy = instrument.cloneNode(true) as HTMLElement
  copy
    .querySelectorAll('[hidden], [aria-hidden=true], details, script, style, .meta')
    .forEach((node) => node.remove())
  for (const item of copy.querySelectorAll('button')) {
    if (item.getAttribute('aria-pressed') === 'true') item.prepend('Selected · ')
    if (item.disabled) item.prepend('Unavailable · ')
  }
  copy.querySelectorAll('b,span,small,div,button,p,pre,li,tr,td,br').forEach((node) => {
    node.before(' ')
    node.after('\n')
  })
  return copy
    .textContent!.replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

const desk = document.createElement('dialog')
desk.id = 'aiDesk'
desk.setAttribute('aria-labelledby', 'deskHeading')
document.body.append(desk)
const votes = new Map<string, boolean>()
let last:
  | {
      id: string
      evidence: string
      actor: string
      question: string
      opinions: Map<string, { source: string; answer: string }>
      byCrew: boolean
      provider: string
    }
  | undefined
let providerPreference = ''
export function resetDesk() {
  votes.clear()
  last = undefined
}
export const deskOpen = () => desk.open
function find<T extends HTMLElement = HTMLElement>(sel: string) {
  return desk.querySelector<T>(sel)!
}
function text(sel: string, s: string) {
  find(sel).textContent = s
}
function show(sel: string, visible: boolean) {
  find(sel).hidden = !visible
}
function links(b: Brief) {
  const nav = find('.deskLinks')
  for (const [type, name, url] of b.sources) {
    const a = document.createElement('a')
    a.textContent = type + ' · ' + name + ' ↗'
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    nav.append(a)
  }
}

export function openDesk(b: Brief, fromNPC: boolean, onClose: () => void) {
  if (desk.open) return
  const life = new AbortController()
  let pending: AbortController | undefined
  let device: Availability = 'unavailable'
  let byCrew = fromNPC
  let busy = false
  const local = withCLI()
  const previous =
    last?.id === b.id && last.evidence === b.evidence && last.actor === b.name ? last : undefined
  desk.innerHTML = `
 <div class="deskTop"><div><small id="deskKicker"></small><h2 id="deskHeading">AI desk</h2></div><button id="deskClose" type="button" aria-label="Close AI desk" autofocus>×</button></div>
 <div class="deskInside">
   <div class="deskCase"><span></span><strong></strong></div>
   <div class="deskTabs"><button id="callTab">Crew call</button><button id="peerTab">Check a draft</button><button id="askTab">Ask an agent</button></div>
   <div id="callPane">
     <div class="crewRow"><b></b><div><strong></strong><span></span></div><small>Archive</small></div>
     <p class="callQuestion"></p>
     <div class="dispatchLog"><small></small><p></p></div>
     <div class="deskButtons"><button id="reviewCall">Review the plan</button><button class="deskPrimary" id="followCall"></button></div>
   </div>
   <div id="peerPane">
     <div class="crewRow"><b></b><div><strong></strong><span></span></div></div>
     <p class="introLine"></p>
     <div class="proposal"><small>Training draft · Unverified</small><p></p></div>
     <div class="deskButtons" id="vote"><button id="support">Back the plan</button><button id="challenge">Challenge it</button></div>
     <div id="ruling" hidden role="status"><strong></strong><p></p></div>
     <button class="deskPrimary" id="crewAsk"></button>
   </div>
   <div id="askPane" hidden>
     <div class="deskRow"><small>Who asks?</small><button id="askSelf">You</button><button id="askCrew"></button></div>
     <label for="deskQuestion" id="askLabel"></label>
     <textarea id="deskQuestion" maxlength="500" rows="4" spellcheck="false"></textarea>
     <div class="deskProviders" aria-label="Agent"></div>
     <p class="deskInfo" id="deskHow"></p>
     <a id="cliSetup" href="https://github.com/NikolayS/PGSimCity-NightShift#ai-desk" target="_blank" rel="noopener noreferrer">Connect your installed agents ↗</a>
     <details id="showBrief"><summary>Inspect brief</summary><textarea readonly rows="7" aria-label="Agent brief"></textarea></details>
     <div class="deskButtons"><button class="deskPrimary" id="askNow"></button><button id="importReply">Paste reply</button><button id="stopAgent" hidden>Cancel</button></div>
     <p id="agentStatus" class="deskInfo" role="status"></p>
     <div id="pastePanel" hidden><label for="externalReply">Agent reply · Text only</label><textarea rows="4" maxlength="5000" id="externalReply"></textarea><button class="deskPrimary" id="compareReply">Compare with crew</button></div>
     <div id="agentResult" hidden><section></section><div><strong></strong><p></p></div>
     <button id="anotherOpinion">Compare another agent ↑</button></div>
   </div>
   <details id="deskReferences"><summary>Check the sources</summary><nav class="deskLinks"></nav></details>
   <div class="deskFoot"><span></span><button id="deskReturn">Back to shift ↗</button></div>
 </div>`
  text('#deskKicker', b.mission + ' / Stop 0' + b.stop)
  text('.deskCase strong', b.incident + ' · ' + b.location)
  text('.deskCase span', b.escalation ? 'Hard drill' : 'On call')
  function profile(pane: string, name: string, role: string) {
    text(pane + ' .crewRow b', name[0])
    text(pane + ' .crewRow strong', name)
    text(pane + ' .crewRow span', role)
  }
  profile('#callPane', b.call.caller, b.call.job)
  profile('#peerPane', b.name, b.role)
  text('.callQuestion', '“' + b.call.question + '”')
  text('.dispatchLog small', b.call.provider + ' · Recorded & edited')
  text('.dispatchLog p', b.call.answer)
  text('#followCall', 'Ask with ' + b.name)
  text(
    '.introLine',
    b.escalation
      ? 'Before this escalation, check the base incident. Would you sign off on this advice?'
      : b.drill.situation + ' Would you sign off on this advice?',
  )
  text('.proposal p', b.drill.claim)
  text('#crewAsk', b.name + ' → ' + b.provider + ' · See the question')
  text('#askCrew', b.name)
  text('.deskFoot span', (b.hard ? 'Clock paused · ' : '') + 'No points at stake')
  links(b)

  function judge(support: boolean) {
    votes.set(b.id, support)
    const correct = support === b.drill.supported
    show('#vote', false)
    show('#ruling', true)
    find('#ruling').classList.toggle('missed', !correct)
    text(
      '#ruling strong',
      (correct ? 'Good call' : 'Take another look') +
        ' · ' +
        (b.drill.supported ? 'Sound advice' : 'The draft missed a risk'),
    )
    text('#ruling p', b.drill.check)
    text('.proposal small', 'Training draft · ' + (b.drill.supported ? 'Supported' : 'Rejected'))
  }
  if (votes.has(b.id)) judge(votes.get(b.id)!)
  find('#support').onclick = () => judge(true)
  find('#challenge').onclick = () => judge(false)

  const field = find<HTMLTextAreaElement>('#deskQuestion')
  const briefField = find<HTMLTextAreaElement>('#showBrief textarea')
  const submit = find<HTMLButtonElement>('#askNow')
  const paste = find<HTMLTextAreaElement>('#externalReply')
  const compare = find<HTMLButtonElement>('#compareReply')
  const me = 'Which reading should I check first, and what would change the decision?'
  const questions = [me, b.question]
  let provider = previous?.provider || providerPreference || (fromNPC ? b.provider : b.call.provider)
  function tab(selected: 'ask' | 'call' | 'peer') {
    for (const name of ['ask', 'call', 'peer']) {
      show('#' + name + 'Pane', name === selected)
      find('#' + name + 'Tab').setAttribute('aria-pressed', String(name === selected))
    }
    desk.scrollTop = 0
  }
  const prompt = () => buildPrompt(b, field.value, byCrew)
  function matching() {
    return last?.id === b.id &&
      last.actor === b.name &&
      last.evidence === b.evidence &&
      last.byCrew === byCrew &&
      last.question === field.value
      ? last
      : undefined
  }
  function change() {
    questions[Number(byCrew)] = field.value
    briefField.value = prompt()
    submit.disabled = busy || !field.value.trim() || (provider === 'Device' && device === 'unavailable')
    show('#agentResult', false)
    const saved = matching()
    if (saved) result(saved.opinions, false)
    show('#pastePanel', false)
    text('#agentStatus', '')
  }
  function author(npc: boolean) {
    byCrew = npc
    find('#askSelf').setAttribute('aria-pressed', String(!npc))
    find('#askCrew').setAttribute('aria-pressed', String(npc))
    text('#askLabel', npc ? b.name + ' · ' + b.role : 'Your question')
    field.value = questions[Number(npc)]
    field.readOnly = npc
    change()
  }
  field.oninput = change
  find('#askSelf').onclick = () => author(false)
  find('#askCrew').onclick = () => author(true)
  find('#callTab').onclick = () => tab('call')
  find('#peerTab').onclick = find('#reviewCall').onclick = () => tab('peer')
  find('#askTab').onclick = () => tab('ask')
  find('#crewAsk').onclick = find('#followCall').onclick = () => {
    if (!busy) {
      author(true)
      select(b.provider)
    }
    tab('ask')
  }

  for (const name of [...providers, 'Device']) {
    const btn = document.createElement('button')
    btn.textContent = name
    btn.onclick = () => {
      providerPreference = name
      select(name)
    }
    find('.deskProviders').append(btn)
  }
  function select(name: string) {
    provider = name
    for (const btn of desk.querySelectorAll('.deskProviders button'))
      btn.setAttribute('aria-pressed', String(btn.textContent === name))
    const native = name === 'Device'
    show('#importReply', !native && !local)
    show('#cliSetup', !native && !local)
    submit.textContent = native
      ? device === 'downloadable'
        ? 'Download model & ask'
        : 'Ask on this device'
      : local
        ? 'Ask ' + name
        : 'Copy for ' + name
    text(
      '#deskHow',
      native
        ? device === 'unavailable'
          ? 'This browser has no compatible text model. Use a coding agent instead.'
          : device === 'available'
            ? 'Runs on this device. Check the answer against the crew’s evidence.'
            : 'The browser may download a large model. Start when you’re ready.'
        : local
          ? 'Uses your installed ' + name + ' account and may consume quota. Only send game data.'
          : 'Paste the brief into ' + name + ', then bring its reply back here. Share game data only.',
    )
    change()
  }
  find('#anotherOpinion').onclick = () => {
    const btn = Array.from(desk.querySelectorAll<HTMLButtonElement>('.deskProviders button')).find(
      (x) => x.textContent !== 'Device' && !matching()?.opinions.has(x.textContent!),
    )
    if (btn) {
      btn.click()
      btn.focus()
    }
    find('.deskProviders').scrollIntoView({ block: 'center' })
  }
  function result(opinions: Map<string, { source: string; answer: string }>, scroll: boolean) {
    const list = find('#agentResult section')
    list.replaceChildren()
    for (const { source, answer } of [...opinions.values()].reverse()) {
      const label = document.createElement('small')
      label.textContent = source + ' · Unverified'
      const message = document.createElement('p')
      message.textContent = answer
      list.append(label, message)
    }
    show(
      '#anotherOpinion',
      providers.some((name) => !opinions.has(name)),
    )
    text('#agentResult strong', b.name + ' · Cross-check')
    text('#agentResult div p', b.hint)
    show('#agentResult', true)
    if (scroll) find('#agentResult').scrollIntoView({ block: 'start' })
  }
  function lock(value: boolean) {
    busy = value
    for (const btn of desk.querySelectorAll<HTMLButtonElement>(
      '.deskRow button,.deskProviders button,#importReply,#crewAsk,#followCall',
    ))
      btn.disabled = value
    field.disabled = value
    submit.disabled = value
    show('#stopAgent', value)
  }
  find('#importReply').onclick = () => {
    show('#pastePanel', true)
    paste.value = ''
    compare.disabled = true
    paste.focus()
  }
  paste.oninput = () => {
    compare.disabled = !paste.value.trim()
  }
  function storeReply(source: string, answer: string) {
    const opinions = matching()?.opinions ?? new Map()
    opinions.delete(provider)
    opinions.set(provider, { source, answer })
    last = {
      id: b.id,
      evidence: b.evidence,
      actor: b.name,
      question: field.value,
      opinions,
      byCrew,
      provider,
    }
    result(opinions, true)
  }
  compare.onclick = () => {
    show('#pastePanel', false)
    storeReply(provider + ' · Pasted', paste.value.trim())
  }
  find('#stopAgent').onclick = () => pending?.abort()
  submit.onclick = async () => {
    if (busy || !field.value.trim()) return
    if (!local && provider !== 'Device') {
      try {
        await navigator.clipboard.writeText(prompt())
        if (life.signal.aborted) return
        text('#agentStatus', 'Brief copied. Use Paste reply to check the answer here.')
      } catch {
        if (life.signal.aborted) return
        find<HTMLDetailsElement>('#showBrief').open = true
        briefField.select()
        text('#agentStatus', 'Copy the selected text using your browser.')
      }
      return
    }
    const request = new AbortController()
    pending = request
    lock(true)
    show('#agentResult', false)
    show('#pastePanel', false)
    const status = (s: string) => {
      if (!life.signal.aborted) text('#agentStatus', s)
    }
    status('Waiting for ' + provider + '…')
    try {
      const reply =
        provider === 'Device'
          ? await localReply(prompt(), request.signal, status)
          : await cliReply(provider as (typeof providers)[number], prompt(), request.signal)
      request.signal.throwIfAborted()
      if (provider === 'Device' && device !== 'available') {
        device = 'available'
        select('Device')
      }
      if (!reply.trim()) throw Error('No reply. Try another agent.')
      status('')
      storeReply(provider === 'Device' ? 'On-device AI' : provider, reply.trim().slice(0, 5000))
    } catch (e) {
      const saved = matching()
      if (!life.signal.aborted && saved) result(saved.opinions, false)
      status(
        request.signal.aborted
          ? 'Request cancelled.'
          : e instanceof Error
            ? e.message
            : 'Unable to get a reply.',
      )
    } finally {
      if (!life.signal.aborted) {
        lock(false)
        pending = undefined
      }
    }
  }
  find('#deskReturn').onclick = find('#deskClose').onclick = () => desk.close()
  desk.onclose = () => {
    life.abort()
    pending?.abort()
    desk.replaceChildren()
    onClose()
  }
  if (previous) questions[Number(previous.byCrew)] = previous.question
  author(previous?.byCrew ?? fromNPC)
  select(provider)
  tab(previous || fromNPC ? 'ask' : 'call')
  desk.showModal()
  desk.scrollTop = 0
  if (previous) result(previous.opinions, true)
  void availability().then((state) => {
    if (life.signal.aborted) return
    device = state
    const btn = find<HTMLButtonElement>('.deskProviders button:last-child')
    btn.classList.toggle('ready', state === 'available')
    btn.title = state === 'unavailable' ? 'No compatible browser model' : 'Browser AI · ' + state
    if (!busy && provider === 'Device') {
      select('Device')
    }
  })
}
