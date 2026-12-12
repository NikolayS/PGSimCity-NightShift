import { type Attempt, countdown } from './attempt'
import { type Pane, lookup, workstation } from './consoleCases'
import './workstation.css'

export const mux = document.querySelector<HTMLDialogElement>('#mux')!

const newWindow = () => ({
  lines: [] as { command: string; output: string }[],
  draft: '',
  index: 0,
  note: '',
  result: 0,
  expanded: false,
})
const newSession = () => [newWindow(), newWindow()] as const
const sessions = new WeakMap<Attempt, { key: string; windows: ReturnType<typeof newSession> }>()
let switchPane: ((to: Pane) => void) | undefined
let active: Pane = 0
let prefix = false

export function muxKey(e: KeyboardEvent) {
  if (e.key === 'Control' || e.key === 'Shift') return mux.open
  if (e.ctrlKey && e.code === 'KeyB' && !e.repeat) {
    e.preventDefault()
    prefix = true
    if (mux.open) mux.classList.add('prefix')
    return true
  }
  if (prefix) {
    prefix = false
    mux.classList.remove('prefix')
    if (['Digit0', 'Digit1', 'KeyN', 'KeyP'].includes(e.code)) {
      e.preventDefault()
      const to = e.code === 'Digit0' ? 0 : e.code === 'Digit1' ? 1 : active === 0 ? 1 : 0
      if (mux.open) switchPane?.(to)
      else document.getElementById(to === 0 ? 'openPsql' : 'openSh')?.click()
      return true
    }
  }
  if (!mux.open) return false
  if (e.code === 'Escape' || e.key === 'Escape') {
    e.preventDefault()
    mux.close()
  }
  return true
}

export function mountWorkstation(a: Attempt, panel: HTMLElement) {
  const w = workstation(a)
  const start: Pane = w.offline ? 1 : 0
  const key = [a.index, a.run.phase, w.host, w.offline].join('/')
  let session = sessions.get(a)
  if (!session || session.key !== key) {
    session = { key, windows: newSession() }
    sessions.set(a, session)
  }
  const windows = session.windows
  const prompt = (pane: Pane) => (pane === 0 ? 'tickets=#' : 'dba@' + w.shellHost + ' ~$')
  const tasks = (pane: Pane) => (pane === 0 ? w.queries : w.shell)
  const first = tasks(start).find((d) => !d.preview)!
  const bar = document.createElement('div')
  bar.className = 'muxStrip'
  bar.innerHTML =
    '<button type="button" id="muxPeek" aria-haspopup="dialog"><b></b><span></span><i>Open ↗</i></button><div class="muxBar"><b>[tmux]</b><button id="openPsql" aria-haspopup="dialog"></button><button id="openSh" aria-haspopup="dialog"></button><span></span></div>'
  bar.querySelector('b')!.textContent = prompt(start)
  bar.querySelector('#muxPeek span')!.textContent = first.command
  bar.querySelector('.muxBar span')!.textContent = w.host + ' · PG' + w.version
  const psql = bar.querySelector<HTMLButtonElement>('#openPsql')!
  const shell = bar.querySelector<HTMLButtonElement>('#openSh')!
  psql.textContent = w.offline ? '0:offline' : '0:psql*'
  psql.disabled = !!w.offline
  shell.textContent = w.offline ? '1:sh*' : '1:sh-'
  bar.querySelector<HTMLButtonElement>('#muxPeek')!.onclick = () => open(start)
  psql.onclick = () => open(0)
  shell.onclick = () => open(1)
  panel.querySelector('#heading')!.after(bar)

  function open(initial: Pane) {
    if (mux.open) return
    const timed = a.level === 'hard'
    const connect = 'psql -h ' + w.host + ' -d tickets'
    mux.innerHTML =
      '<div class="muxHeader"><strong>tmux</strong><span>Mission simulation</span>' +
      (timed ? '<time>' + countdown(a.remaining) + '</time>' : '') +
      '<button id="muxBack" type="button">Back to desk ×</button></div>' +
      '<div class="muxSession"><strong></strong><span></span></div>' +
      '<div class="muxLog" tabindex="0" role="log" aria-label="Command history"></div>' +
      '<form autocomplete="off"><label for="muxInput"></label><input id="muxInput" aria-label="Type a practice command" type="text" spellcheck="false" autocapitalize="none" autocomplete="off" autocorrect="off" maxlength="480" enterkeyhint="go" placeholder="Type help or pick a check"><button type="submit">Run ↵</button></form>' +
      '<div class="muxBar"><b>[oncall]</b><button id="muxPsql"></button><button id="muxSh"></button><span>Ctrl+b · n</span></div>' +
      '<div class="muxNote" aria-live="polite"></div><div class="muxChecks" aria-label="Run a check"></div>'
    const q = <T extends HTMLElement = HTMLElement>(s: string) => mux.querySelector<T>(s)!
    const input = q<HTMLInputElement>('input'),
      log = q('.muxLog'),
      note = q('.muxNote')
    const back = q<HTMLButtonElement>('#muxBack')
    const p = q<HTMLButtonElement>('#muxPsql'),
      sh = q<HTMLButtonElement>('#muxSh')
    const touch = matchMedia('(pointer: coarse)').matches
    const tip = () =>
      active === 0
        ? 'Run a listed query or type help. The output follows this request.'
        : 'Run a listed check on the simulated host. Type help for commands.'
    function render() {
      const win = windows[active]
      log.replaceChildren()
      for (const line of win.lines) {
        const block = document.createElement('div')
        const ps = document.createElement('b')
        ps.textContent = prompt(active) + ' '
        block.append(ps, document.createTextNode(line.command))
        if (line.output) {
          const out = document.createElement('pre')
          out.textContent = line.output
          block.append(out)
        }
        log.append(block)
      }
      note.textContent = win.note || tip()
      log.scrollTop = log.scrollHeight
    }
    function add(command: string, output: string, message = '') {
      const win = windows[active]
      win.lines.push({ command, output })
      if (win.lines.length > 30) win.lines.shift()
      win.index = win.lines.length
      win.note = message
      render()
    }
    function run(line: string) {
      const raw = line.trim()
      if (!raw) return
      const win = windows[active]
      input.value = win.draft = ''
      if ((!active && raw === '\\q') || (active && raw === 'exit')) return mux.close()
      if (raw === 'clear') {
        win.lines = []
        win.index = 0
        win.note = ''
        return render()
      }
      if (active === 0 && ['\\x', '\\x on', '\\x off'].includes(raw)) {
        win.expanded = raw === '\\x' ? !win.expanded : raw === '\\x on'
        return add(
          raw,
          'Expanded display is ' + (win.expanded ? 'on.' : 'off.'),
          'Run a query to see the new format.',
        )
      }
      if (active === 0 && raw === '\\echo :DBNAME') return add(raw, 'tickets')
      if (active === 0 && raw === '\\echo :HOST') return add(raw, w.host)
      if (raw === 'help' || raw === '\\?')
        return add(
          raw,
          tasks(active)
            .map((d) => d.command)
            .join('\n') +
            (active === 0
              ? '\n\\x   toggle vertical results\n\\echo :HOST   \\echo :DBNAME   \\q'
              : '\necho $?   exit' + (w.offline ? '' : '\n' + connect)) +
            '\n\n↑ ↓  history    clear  clear screen\nCtrl+b then 0 / 1 or n  switch windows\nEsc  return to the desk',
          'Only listed checks are simulated. Nothing runs on your machine or a server.',
        )
      if (active && raw === 'echo $?') {
        const code = win.result
        win.result = 0
        return add(raw, String(code))
      }
      if (active && !w.offline && raw === connect) return select(0)
      const check = lookup(w, active, raw)
      if (!check) {
        win.result = 127
        return add(raw, '', 'Outside this exercise. Type help or tap one of the supported checks below.')
      }
      win.result = 0
      let message = check.note
      if (check.preview) {
        const { op, n } = check.preview
        const button = panel.querySelector<HTMLButtonElement>('[data-op="' + op + '"][data-n="' + n + '"]')
        if (button && !button.disabled) {
          button.click()
          if (op === 'query') message += ' Your filter is selected at the desk.'
        } else if (op === 'query') message += ' Run Original first to enable this filter at the desk.'
        else if (!button) message = 'Dry run already recorded. Green is still a physical standby.'
      }
      add(raw, win.expanded && check.expanded ? check.expanded : check.output, message)
    }
    function select(to: Pane) {
      if (!to && w.offline) {
        note.textContent = w.offline
        return
      }
      if (mux.open) windows[active].draft = input.value
      active = to
      const win = windows[to],
        checks = tasks(to)
      p.disabled = !!w.offline
      p.textContent = w.offline ? '0:offline' : to === 0 ? '0:psql*' : '0:psql-'
      sh.textContent = to === 1 ? '1:sh*' : '1:sh-'
      for (const [i, b] of [p, sh].entries()) b.setAttribute('aria-pressed', String(i === to))
      q('.muxSession strong').textContent =
        to === 0 ? 'psql  /  ' + w.host + '  /  tickets' : 'sh  /  ' + w.shellHost
      q('.muxSession span').textContent = to === 0 ? 'PostgreSQL ' + w.version : 'Local drill'
      q('label').textContent = prompt(to)
      input.value = win.draft
      win.index = win.lines.length
      const buttons = q('.muxChecks')
      buttons.replaceChildren()
      for (const check of checks) {
        const b = document.createElement('button')
        b.textContent = check.label.replaceAll('_', ' ')
        b.title = check.command
        b.onclick = () => {
          run(check.command)
          if (!touch) input.focus({ preventScroll: true })
        }
        buttons.append(b)
      }
      const initialCheck = checks.find((d) => !d.preview)
      if (initialCheck && !win.lines.length)
        add(initialCheck.command, initialCheck.output, w.offline || initialCheck.note)
      else render()
      if (!touch && mux.open) input.focus({ preventScroll: true })
    }
    back.onclick = () => mux.close()
    p.onclick = () => select(0)
    sh.onclick = () => select(1)
    switchPane = select
    input.onkeydown = (e) => {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
      e.preventDefault()
      const win = windows[active]
      if (win.index === win.lines.length) win.draft = input.value
      win.index = Math.max(0, Math.min(win.lines.length, win.index + (e.key === 'ArrowUp' ? -1 : 1)))
      input.value = win.lines[win.index]?.command ?? win.draft
    }
    q<HTMLFormElement>('form').onsubmit = (e) => {
      e.preventDefault()
      run(input.value)
    }
    mux.onclose = () => {
      prefix = false
      switchPane = undefined
      mux.classList.remove('prefix')
      mux.replaceChildren()
      if (panel.isConnected && !bar.isConnected)
        panel.querySelector<HTMLButtonElement>('#muxPeek')?.focus({ preventScroll: true })
    }
    select(initial)
    mux.showModal()
    if (!touch) input.focus({ preventScroll: true })
    log.scrollTop = log.scrollHeight
  }
}
