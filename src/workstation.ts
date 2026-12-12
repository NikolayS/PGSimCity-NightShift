import { type Attempt, countdown } from './attempt'
import { type Pane, type Workstation, type Diagnostic, lookup, workstation } from './consoleCases'
import { LocalRuntime } from './session'
import './workstation.css'

export const mux = document.querySelector<HTMLDialogElement>('#mux')!
type Tab = Pane | 2
type Entry = { command: string; output: string; stderr?: string; code?: number }
const createWindow = () => ({
  lines: [] as Entry[],
  draft: '',
  index: 0,
  note: '',
  busy: false,
  expanded: false,
})
const createLab = () => ({
  windows: [createWindow(), createWindow(), createWindow()],
  engines: [new LocalRuntime(0), new LocalRuntime(1)],
})
let lab: ReturnType<typeof createLab> | undefined,
  owner: Attempt | undefined,
  lastPhase = -1,
  hostKey = ''
let active: Tab = 0,
  prefix = false
let refreshPane: (() => void) | undefined
let switchPane: ((tab: Tab) => void) | undefined
const prompt = (w: Workstation, to: Tab) =>
  to === 0 ? 'postgres=#' : to === 1 ? 'dba@' + w.shellHost + ' $' : 'case ›'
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
    if (['Digit0', 'Digit1', 'Digit2', 'KeyN', 'KeyP'].includes(e.code)) {
      e.preventDefault()
      const to = (
        e.code.startsWith('Digit') ? Number(e.code.slice(-1)) : (active + (e.code === 'KeyN' ? 1 : 2)) % 3
      ) as Tab
      if (mux.open) switchPane?.(to)
      else document.getElementById(['openPsql', 'openSh', 'openCase'][to])?.click()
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

export function openStreetLab(a: Attempt) {
  open(a, 0)
}
export function mountWorkstation(a: Attempt, panel: HTMLElement) {
  const w = workstation(a)
  const first = w.offline ? 1 : 0
  const bar = document.createElement('div')
  bar.className = 'muxStrip'
  bar.innerHTML =
    '<button type="button" id="muxPeek" aria-haspopup="dialog"><b></b><span></span><i>Open ~</i></button><div class="muxBar"><b>[tmux]</b><button id="openPsql">0:psql</button><button id="openSh">1:sh</button><button id="openCase">2:case</button><span></span></div>'
  bar.querySelector('b')!.textContent = prompt(w, first)
  bar.querySelector('#muxPeek span')!.textContent = first ? 'ls' : '\\d'
  bar.querySelector('.muxBar span')!.textContent = w.host + ' · PG' + w.version + ' sim'
  bar.querySelector<HTMLButtonElement>('#muxPeek')!.onclick = () => open(a, first, panel)
  bar.querySelectorAll<HTMLButtonElement>('.muxBar button').forEach((b, i) => {
    b.setAttribute('aria-haspopup', 'dialog')
    b.onclick = () => open(a, i as Tab, panel)
  })
  panel.querySelector('#heading')!.after(bar)
}
function open(a: Attempt, initial: Tab, panel?: HTMLElement) {
  if (mux.open) return
  const w = workstation(a)
  if (!lab || owner !== a || lastPhase !== a.run.phase) {
    lab?.engines.forEach((e) => e.stop())
    lab = createLab()
    owner = a
    lastPhase = a.run.phase
    active = initial
  }
  // The command set changes when Green is ready for a dry run or upgrade.
  const key = w.shell.map((d) => d.command).join('\n')
  if (key !== hostKey) {
    lab.engines[1].stop()
    lab.windows[1] = createWindow()
    hostKey = key
  }
  // A case is a fresh snapshot of the current desk, including recent choices.
  lab.windows[2] = createWindow()
  const { windows, engines } = lab
  const timed = panel && a.level === 'hard'
  mux.innerHTML =
    '<div class="muxHeader"><strong>tmux</strong><span>Night Shift</span>' +
    (timed ? '<time>' + countdown(a.remaining) + '</time>' : '') +
    '<button id="resetLab" title="Discard changes in this window">Reset</button><button id="muxBack">Esc · Back ×</button></div>' +
    '<div class="muxSession"><strong></strong><span></span></div>' +
    '<div class="muxLog" role="log" tabindex="0" aria-label="Command history"></div>' +
    '<form autocomplete="off"><label for="muxInput"></label><input id="muxInput" type="text" aria-label="Command" spellcheck="false" autocapitalize="none" autocomplete="off" autocorrect="off" maxlength="8192" enterkeyhint="go"><button type="submit">Run ↵</button></form>' +
    '<div class="muxBar"><b>[oncall]</b><button id="muxPsql"></button><button id="muxSh"></button><button id="muxCase"></button><span>Ctrl+b · n</span></div>' +
    '<div class="muxNote" aria-live="polite"></div><div class="muxChecks" aria-label="Run a check"></div>'
  const q = <T extends HTMLElement = HTMLElement>(s: string) => mux.querySelector<T>(s)!
  const input = q<HTMLInputElement>('input'),
    log = q('.muxLog'),
    note = q('.muxNote'),
    reset = q<HTMLButtonElement>('#resetLab')
  const touch = matchMedia('(pointer: coarse)').matches
  const names = ['0:psql', '1:sh', '2:case']
  const tabs = Array.from(mux.querySelectorAll<HTMLButtonElement>('.muxBar button'))
  const local = (label: string, command: string): Diagnostic => ({ label, command, output: '', note: '' })
  const gate = w.queries.filter((d) => d.preview?.op === 'query')
  const checks = [
    [
      ...gate,
      local('Relations', '\\d'),
      local('Describe orders', '\\d orders'),
      local('Version', 'SELECT version();'),
      local('Help', '\\?'),
    ],
    [
      ...w.shell,
      local('Files', 'ls -la'),
      local('Service', 'systemctl status postgresql'),
      local('Cluster', 'patronictl list'),
    ],
    w.queries.filter((d) => !d.preview),
  ]
  const tips = [
    'Real PostgreSQL in your browser · Sample data resets at the next stop. See 2:case for the mission hosts.',
    'Virtual files and shell. PostgreSQL utilities, systemctl and patronictl are simulated.',
    w.offline || 'Mission snapshot · These readings come from the scenario. Run your own SQL in 0:psql.',
  ]
  const alive = () => mux.open && input.isConnected
  let submitted = false
  refreshPane = () => {
    if (!alive()) return
    render()
    if (submitted && !windows[active].busy) {
      submitted = false
      void run(input.value)
    }
  }
  function render() {
    const win = windows[active],
      runtime = engines[active]
    mux.dataset.busy = String(win.busy)
    q('.muxSession strong').textContent =
      active === 0
        ? 'psql / local sample'
        : active === 1
          ? 'sh / ' + w.shellHost + ' · simulated host'
          : w.host + ' / tickets'
    q('.muxSession span').textContent =
      active === 2
        ? 'PG' + w.version + ' · simulation'
        : runtime?.banner || (win.busy ? 'Starting WASM…' : 'Offline · Reset to retry')
    input.placeholder =
      active === 2 ? 'Pick a reading or open 0:psql' : win.busy ? 'Working…' : 'Type a command or help'
    input.readOnly = submitted || active === 2
    q<HTMLButtonElement>('form button').disabled = submitted
    q<HTMLFormElement>('form').hidden = active === 2
    reset.hidden = active === 2
    q('label').textContent = prompt(w, active)
    q('.muxChecks')
      .querySelectorAll('button')
      .forEach((b) => (b.disabled = win.busy))
    log.replaceChildren()
    for (const line of win.lines) {
      const block = document.createElement('div')
      const ps = document.createElement('b')
      ps.textContent = prompt(w, active) + ' '
      block.append(ps, document.createTextNode(line.command))
      for (const [s, error] of [
        [line.output, false],
        [line.stderr, true],
      ] as const) {
        if (!s) continue
        const out = document.createElement('pre')
        out.textContent = s
        if (error) out.className = 'err'
        block.append(out)
      }
      if (line.code && active === 1) {
        const code = document.createElement('small')
        code.textContent = 'exit ' + line.code
        code.className = 'err'
        block.append(code)
      }
      log.append(block)
    }
    if (!win.lines.length) log.textContent = win.busy ? 'Loading the local runtime…' : tips[active]
    note.textContent = submitted
      ? 'Queued. Your command will run when this window is ready.'
      : win.busy
        ? runtime?.banner
          ? 'Running… Ctrl+C cancels and resets this session.'
          : 'Starting locally… You can type while the engine loads.'
        : win.note || tips[active]
    log.scrollTop = log.scrollHeight
  }
  function preview(d: Diagnostic) {
    if (!d.preview) return d.note
    const { op, n } = d.preview
    if (!panel) return 'Practice only. Visit the station to apply this check.'
    const b = panel.querySelector<HTMLButtonElement>('[data-op="' + op + '"][data-n="' + n + '"]')
    if (b && !b.disabled) {
      b.click()
      return d.note + (op === 'query' ? ' Filter selected at the desk.' : '')
    }
    return op === 'query' ? 'Run Original before selecting a filter.' : 'Dry run already recorded.'
  }
  async function run(raw: string, reading?: Diagnostic) {
    const tab = active,
      win = windows[tab]
    raw = raw.trim()
    if (!raw || win.busy) return
    input.value = win.draft = ''
    if ((tab === 0 && raw === '\\q') || (tab === 1 && raw === 'exit')) return mux.close()
    if (raw === 'clear') {
      win.lines = []
      win.index = 0
      win.note = ''
      render()
      return
    }
    if (tab === 1 && raw === 'psql') {
      select(0)
      return
    }
    const entry: Entry = { command: raw, output: '' }
    win.lines.push(entry)
    if (win.lines.length > 40) win.lines.shift()
    win.index = win.lines.length
    win.note = ''
    if (tab === 2 && reading) {
      entry.output = reading.output
      win.note = reading.note
    } else if (raw === 'help' || raw === '\\?') {
      entry.output =
        (tab === 0
          ? 'SQL · CREATE, INSERT, SELECT, EXPLAIN, BEGIN, ROLLBACK…\n\\d  \\dt  \\di  \\dv  \\ds  \\dm  \\d+ orders\n\\du  \\dn  \\dx  \\l  \\conninfo  \\echo  \\x  \\q'
          : 'ls -la   pwd   cat README   grep   pipelines\npsql   echo $?   exit\n' +
            w.shell.map((d) => d.command).join('\n')) +
        '\n↑ ↓  history · Ctrl+B then 0 / 1 / 2 or N · clear · Esc\nReset discards changes in this window.'
    } else if (tab === 0 && ['\\x', '\\x on', '\\x off'].includes(raw)) {
      win.expanded = raw === '\\x' ? !win.expanded : raw === '\\x on'
      entry.output = 'Expanded display is ' + (win.expanded ? 'on.' : 'off.')
    } else if (tab !== 2) {
      win.busy = true
      const engine = engines[tab]
      render()
      try {
        await engine.start(w)
        if (windows[tab] !== win) return
        const result = await engine.execute(raw, win.expanded)
        Object.assign(entry, result)
        const check = lookup(w, tab, raw)
        if (result.code === 0 && check?.preview && alive() && windows[tab] === win) {
          const p = check.preview
          if (p.op === 'query' && result.value !== (p.n === 2 ? '9999' : '0'))
            win.note = 'The sample has changed. Reset the SQL lab to reproduce the incident.'
          else win.note = preview(check)
        }
      } catch (e) {
        entry.stderr = (e as Error).message
        entry.code = 1
      } finally {
        win.busy = false
      }
    }
    if (lab?.windows === windows && windows[tab] === win && tab === active) refreshPane?.()
  }
  function select(tab: Tab) {
    if (mux.open && active === tab) return
    submitted = false
    if (mux.open) windows[active].draft = input.value
    active = tab
    const win = windows[tab]
    input.value = win.draft
    win.index = win.lines.length
    tabs.forEach((b, i) => {
      b.textContent = names[i] + (i === tab ? '*' : '')
      b.setAttribute('aria-pressed', String(i === tab))
    })
    const actions = q('.muxChecks')
    actions.replaceChildren()
    for (const d of checks[tab]) {
      const b = document.createElement('button')
      b.textContent = d.label.replaceAll('_', ' ')
      b.title = d.command
      b.onclick = () => {
        void run(d.command, d)
        if (!touch && active !== 2) input.focus({ preventScroll: true })
      }
      actions.append(b)
    }
    render()
    if (!win.lines.length && checks[tab].length) {
      const d = checks[tab].find((c) => !c.preview)!
      void run(d.command, d)
    }
    if (!touch && mux.open && tab !== 2) input.focus({ preventScroll: true })
  }
  function restart() {
    if (active === 2) return
    engines[active].stop()
    windows[active] = createWindow()
    engines[active] = new LocalRuntime(active)
    submitted = false
    input.value = ''
    render()
    const d = checks[active].find((c) => !c.preview)!
    void run(d.command, d)
    if (!touch) input.focus({ preventScroll: true })
  }
  reset.onclick = restart
  q('#muxBack').onclick = () => mux.close()
  tabs.forEach((b, i) => (b.onclick = () => select(i as Tab)))
  switchPane = select
  input.onkeydown = (e) => {
    if (e.ctrlKey && e.code === 'KeyC' && windows[active].busy && !getSelection()?.toString()) {
      e.preventDefault()
      restart()
      return
    }
    if (submitted || !['ArrowUp', 'ArrowDown'].includes(e.key) || active === 2) return
    e.preventDefault()
    const win = windows[active]
    if (win.index === win.lines.length) win.draft = input.value
    win.index = Math.max(0, Math.min(win.lines.length, win.index + (e.key === 'ArrowUp' ? -1 : 1)))
    input.value = win.lines[win.index]?.command ?? win.draft
  }
  q<HTMLFormElement>('form').onsubmit = (e) => {
    e.preventDefault()
    if (windows[active].busy && input.value.trim()) {
      submitted = true
      render()
      return
    }
    void run(input.value)
  }
  mux.onclose = () => {
    if (mux.open || !input.isConnected) return
    windows[active].draft = input.value
    prefix = false
    switchPane = undefined
    refreshPane = undefined
    mux.classList.remove('prefix')
    mux.replaceChildren()
    if (panel && !panel.contains(document.activeElement))
      panel.querySelector<HTMLButtonElement>('#openPsql')?.focus({ preventScroll: true })
  }
  select(initial)
  mux.showModal()
  if (!touch && initial !== 2) input.focus({ preventScroll: true })
  log.scrollTop = log.scrollHeight
}
