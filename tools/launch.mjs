// Run on ?pg19 in a fresh Chrome driver profile, on desktop or with CDP_MOBILE=1.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
export async function runSequence({ send, logs, output, url }) {
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  const snap = async (tag) =>
    writeFileSync(
      output.replace('.png', '-' + tag + '.png'),
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const until = async (expression, polls = 180) => {
    for (let i = 0; i < polls; i++) {
      if (await ev(expression)) return
      await sleep(80)
    }
    throw Error('Timeout: ' + expression)
  }
  const hit = async (sel) => {
    const [x, y, visible] = await ev(`(()=>{
      const el=document.querySelector(${JSON.stringify(sel)})
      if(el.closest('#panel'))el.scrollIntoView({block:'nearest',behavior:'instant'})
      const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
      return [x,y,el.contains(document.elementFromPoint(x,y))]
    })()`)
    assert.ok(visible, 'Covered control: ' + sel)
    if (await ev('navigator.maxTouchPoints>0')) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      for (let type of ['mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, x, y })
    }
    await sleep(180)
  }

  const key = async (code, type = 'keydown') =>
    ev('dispatchEvent(new KeyboardEvent(' + JSON.stringify(type) + ',{code:' + JSON.stringify(code) + '}))')
  const click = (id) => hit('#' + id)
  const err = () => console.log(logs.filter((s) => /error|exception/i.test(s)).slice(0, 4))
  const title = 'document.body.dataset.mode==="menu" && !document.getElementById("arrival")'
  const is = (mode) => "document.body.dataset.mode==='" + mode + "'"

  const finger = await ev('navigator.maxTouchPoints>0')
  const stat = async (tag) =>
    console.log(
      tag,
      await ev(
        'JSON.stringify([document.body.dataset.mode,document.body.dataset.inspect,Math.floor(performance.now()),panel.scrollTop,panel.scrollHeight,panel.clientHeight,panel.scrollWidth,panel.clientWidth])',
      ),
    )
  const shot = async (tag) => {
    await sleep(180)
    await stat(tag)
    assert.ok(await ev('panel.scrollWidth <= panel.clientWidth+1'), tag)
    await snap(tag)
  }
  const op = async (what, n) => {
    await hit('[data-op="' + what + '"]' + (n == null ? '' : '[data-n="' + n + '"]'))
    await sleep(85)
  }
  await until(title, 800)
  if (new URL(url).searchParams.has('brief')) {
    const sizes = finger
      ? [
          [320, 568],
          [320, 640],
          [360, 740],
          [390, 844],
          [768, 1024],
          [568, 320],
          [667, 375],
          [844, 390],
          [390, 844],
        ]
      : [
          [1366, 768],
          [800, 600],
          [1024, 768],
          [1280, 720],
          [1512, 900],
          [1366, 768],
        ]
    for (const [w, h] of sizes) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: h,
        deviceScaleFactor: 1,
        mobile: finger,
      })
      await sleep(160)
      await snap('title' + w)
      const issues = await ev(`(() => {
        const controls = document.querySelectorAll('#welcome button,#start,#choose,#help,#watch,#lab,#titleLevel button,#dispatchDock button')
        const covered = [...controls].filter(el=>{
          if(!el.offsetWidth) return !el.closest("#dispatchDock")
          const r=el.getBoundingClientRect()
          return !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }).map(el=>el.id||el.innerText)
        const a=firstTicket.getBoundingClientRect(), b=dispatchDock.getBoundingClientRect()
        if (a.right>b.left && b.width && a.top < b.bottom && a.bottom > b.top)covered.push("request text")
        return covered
      })()`)
      assert.deepEqual(issues, [], w + 'x' + h + ' covered controls ' + issues.join(', '))
    }
    assert.match(await ev('firstTicket.textContent'), /50 TiB/)
    await click('welcome-navigate')
    assert.match(await ev('firstTicket.textContent'), /Backend Row/)
    assert.match(await ev('firstTicket.textContent'), finger ? /swipe/ : /WASD/)
    await click('welcome-hint')
    assert.match(await ev('firstTicket.textContent'), /system ID/)
    await snap('clue')
    await click('welcome-request')
    await click('start')
    await until(is('play'))
    await snap('street')
    await click('street-request')
    assert.match(await ev('ticket.innerText'), /50 TiB/i)
    await snap('ticket')
    await click('ticket-hint')
    await snap('hint')
    await click('ticket-navigate')
    await snap('nav')
    assert.ok(await ev('ticket.querySelector("canvas").width>0'))
    await click('ticketAction')
    await until('!document.querySelector("#use").hidden')
    await click('street-navigate')
    await snap('near')
    await click('ticketAction')
    await until(is('terminal'))
    await snap('console')
    const matched = await ev(
      '[...panel.querySelectorAll("[data-op=select]")].findIndex(el=>el.innerText.includes("7D2"))',
    )
    await op('select', matched)
    const saved = await ev('panel.innerHTML')
    await hit('#consoleRequest')
    await click('ticket-hint')
    assert.match(await ev('ticket.innerText'), /schema changes/i)
    await snap('clue2')
    await click('ticketAction')
    assert.equal(await ev('panel.innerHTML'), saved)
    assert.equal(await ev('document.body.dataset.mode'), 'terminal')
    assert.ok(!logs.some((l) => /EXCEPTION|\[error\]/i.test(l)))
    console.log('Briefing, request, hint, route, console and retained choices passed')
    return
  }
  await snap('menu')
  await ev(
    'window.lockRequests=0;document.addEventListener("pointerlockchange",()=>{if(document.pointerLockElement)window.lockRequests++})',
  )
  const direct = new URL(url).searchParams.has('click')
  await click('start')
  const directSql = new URL(url).searchParams.has('sql')
  await until(is(directSql ? 'terminal' : 'play'))
  const start = await ev('performance.now()')
  if (!directSql) {
    await snap('street')
    const bring = new URL(url).searchParams.has('bringSQL')
    if (bring) {
      await key('Backquote')
      await key('Backquote', 'keyup')
      await until('mux.open&&mux.dataset.busy==="false"', 700)
      await click('muxInput')
      await send('Input.insertText', {
        text: "select slot from spares where system_id='7D2' and major=18 and physical",
      })
      await hit('#mux form button')
      await until('mux.dataset.busy==="false"')
      await click('testSql')
      await until('mux.dataset.busy==="false"', 700)
      assert.ok(await ev('applySql.hidden && mux.innerText.includes("Verified · Visit")'))
      await click('muxBack')
    }
    if (new URL(url).searchParams.has('free')) {
      assert.ok(
        await ev('!performance.getEntriesByType("resource").some(r=>/worker.*js|\\.wasm/.test(r.name))'),
      )
      const esc = async () => {
        await key('Escape')
        await key('Escape', 'keyup')
      }
      await key('Backquote')
      await key('Backquote', 'keyup')
      await until('mux.open && mux.dataset.busy==="false"', 600)
      console.log(await ev('mux.innerText.slice(0,530)'))
      assert.match(await ev('mux.innerText'), /orders_id_seq/)
      await esc()
      await until('!mux.open')
      await esc()
      await until(is('pause'))
      await hit('#audioLayers button')
      await esc()
      await until(is('play'))
      await snap('noBloom')
      await send('Page.bringToFront')
      await ev(
        'window.originalLock=world.requestPointerLock;world.requestPointerLock=function(){window.lockCalled=true;return originalLock.call(this).catch(e=>{window.lockDenied=String(e);throw e})}',
      )
      await click('mouseLook')
      await until('!!document.pointerLockElement||!!window.lockDenied', 45)
      console.log(await ev('[window.lockCalled,window.lockDenied,document.hasFocus(),brief.textContent]'))
      if (await ev('!!window.lockDenied')) {
        assert.match(await ev('brief.textContent'), /unavailable/)
        console.log('Browser refused capture, drag fallback tested')
        return
      }
      await snap('locked')
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Escape',
        code: 'Escape',
        windowsVirtualKeyCode: 27,
      })
      await send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Escape',
        code: 'Escape',
        windowsVirtualKeyCode: 27,
      })
      await until('!document.pointerLockElement')
      assert.ok(await ev(is('play')))
      console.log('Street console, Escape, bloom and pointer lock passed')
      return
    }
    if (new URL(url).searchParams.has('roam')) {
      const mouse = (type, x, y) =>
        send('Input.dispatchMouseEvent', {
          type,
          x,
          y,
          button: 'left',
          buttons: type === 'mouseReleased' ? 0 : 1,
          clickCount: 1,
        })
      const [w, h] = await ev('[innerWidth,innerHeight]')
      const press = async (x, y) => {
        await mouse('mousePressed', x * w, y * h)
        await mouse('mouseReleased', x * w, y * h)
        await sleep(160)
      }
      const escape = async () => {
        await key('Escape')
        await key('Escape', 'keyup')
        await until(is('play'))
      }
      await press(0.68, 0.65)
      await until(is('dialogue'))
      assert.match(await ev('panel.innerText'), /Mara/i)
      await escape()
      const marker = () => ev('beacon.style.left')
      const left = await marker()
      await mouse('mousePressed', 0.23 * w, 0.47 * h)
      await mouse('mouseMoved', 0.23 * w + 75, 0.47 * h)
      await mouse('mouseReleased', 0.23 * w + 75, 0.47 * h)
      await sleep(160)
      assert.notEqual(await marker(), left)
      assert.ok(await ev('walkPoint.hidden&&!guide.classList.contains("walking")'))
      await snap('drag')
      await press(0.28, 0.8)
      assert.ok(await ev('!walkPoint.hidden'))
      await click('guide')
      assert.ok(await ev('walkPoint.hidden&&!guide.classList.contains("walking")'))
      await click('guide')
      assert.ok(await ev('guide.classList.contains("walking")'))
      await key('KeyW')
      await key('KeyW', 'keyup')
      await sleep(80)
      assert.ok(await ev('!guide.classList.contains("walking")'))
      await click('beacon')
      await until('!document.querySelector("#use").hidden')
      await snap('arrived')
      await press(0.5, 0.5)
      await until(is('terminal'))
      await escape()
      await click('pause')
      await hit('#panel .primary')
      await until(is('play'))
      assert.equal(await ev('window.lockRequests'), 0)
      assert.ok(await ev('!document.pointerLockElement'))
      err()
      console.log(
        'Crew, drag, street walking, cancellation, beacon, kiosk and resume passed without mouse lock',
      )
      return
    }
    if (direct) {
      assert.match(await ev('guide.innerText'), /walk to/i)
      await click('guide')
    } else if (finger) {
      const p = await ev(
        '(()=>{const r=guide.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()',
      )
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] })
    } else await key('KeyR')
    await until(
      '!document.querySelector("#use").hidden',
      new URL(url).searchParams.has('mission') ? 850 : 180,
    )
    if (!direct) {
      if (finger) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      else await key('KeyR', 'keyup')
    }
    await snap('near')
    await click('use')
    await until(is('terminal'))
    console.log('First decision ms', Math.round((await ev('performance.now()')) - start))
    await shot('decision')
    if (bring) {
      await click('openPsql')
      assert.ok(await ev('!applySql.hidden'))
      await click('starter')
      assert.ok(await ev('applySql.hidden'))
      await ev(
        'muxInput.value="SELECT slot FROM spares WHERE major=18 AND physical AND system_id=\'7D2\'"; muxInput.dispatchEvent(new Event("input"))',
      )
      await click('testSql')
      await until('!applySql.hidden')
      await click('applySql')
      assert.equal(await ev('document.body.dataset.inspect'), 'ready')
      console.log('Street result carried to the desk, invalidated by edits and re-verified')
      return
    }
  } else {
    assert.ok(await ev('mux.open'))
  }
  if (new URL(url).searchParams.has('sqlplay')) {
    const mission = +(new URL(url).searchParams.get('mission') || 1)
    if (!directSql) await click('openPsql')
    const idle = async () => until('mux.dataset.busy==="false"', 700)
    const enter = async (sql) => {
      await ev('muxInput.value="";muxInput.dispatchEvent(new Event("input"))')
      await click('muxInput')
      await send('Input.insertText', { text: sql })
      await hit('#testSql')
      await idle()
      console.log(await ev("mux.querySelector('.muxLog>div:last-child')?.innerText.slice(-280)"))
    }
    await idle()
    await click('starter')
    await snap('example')
    await click('testSql')
    await idle()
    assert.ok(await ev('applySql.hidden && mux.innerText.includes("× ")'))
    await snap('retry')
    if (mission === 3) {
      await enter('SELECT 9999')
      assert.match(await ev('mux.innerText'), /Multiple bans/)
      assert.ok(await ev('applySql.hidden'))
    }
    await enter(
      [
        "SELECT slot FROM spares WHERE physical AND major=18 AND system_id = '7D2';",
        "SELECT name FROM pg_wait_events WHERE type='Buffer' AND name <> 'BufferCleanup';",
        'SELECT o.id FROM orders AS o\nWHERE NOT EXISTS (\n  SELECT FROM blocked AS b WHERE b.id = o.id\n);',
        'SELECT relname FROM worker_queue WHERE do_vacuum OR do_analyze ORDER BY score DESC LIMIT 2',
        'SELECT rate FROM rewrite_windows WHERE rate*seconds<=104000000 AND rate*seconds*512<=30::bigint*1024*1024*1024',
      ][mission - 1],
    )
    assert.ok(await ev('!applySql.hidden'))
    await snap('solved')
    await click('applySql')
    await until(is(mission === 1 || mission === 5 ? 'terminal' : 'notes'))
    await shot('applied')
    if (mission === 3) {
      await sleep(1500)
      await snap('boarding')
      await sleep(2250)
      await snap('departure')
      await sleep(2400)
      await snap('clear')
      await until('departureStatus.textContent==="Departed"')
      await hit('.handoffRadio summary')
      await hit('.handoffRadio button')
      const response = await ev("panel.querySelector('.handoffRadio p').textContent")
      await hit('.handoffRadio button:nth-child(2)')
      assert.notEqual(await ev("panel.querySelector('.handoffRadio p').textContent"), response)
      await snap('handoff')
      await hit('.handoffRadio summary')
      await hit('#panel .secondary')
      await until('departureStatus.textContent==="Gates opening"')
      await hit('#panel .primary')
      await until(is('play'))
    }
    err()
    assert.ok(!logs.some((l) => /EXCEPTION|\[error\]/i.test(l)))
    console.log('Player SQL verified and applied', mission)
    return
  }
  if (new URL(url).searchParams.has('mux')) {
    const idle = async () => {
      await until('mux.dataset.busy==="false"', 1600)
    }
    const last = async () => await ev("mux.querySelector('.muxLog>div:last-child')?.innerText")
    const typeLine = async (text) => {
      await click('muxInput')
      await send('Input.insertText', { text })
      await hit('#mux form button')
      await idle()
      console.log(text, (await last())?.slice(0, 150))
    }
    if (new URL(url).searchParams.has('recovery')) {
      assert.ok(await ev('openPsql'))
      await click('openSh')
      await idle()
      assert.match(await ev('mux.innerText'), /pg_verifybackup/)
      await snap('offline')
      await click('muxBack')
      assert.ok(await ev('!mux.open'))
      console.log('Stopped server defaults to shell')
      return
    }
    const gate = new URL(url).searchParams.get('mission') === '3'
    const checkWindow = async (tag) => {
      await snap(tag)
      assert.ok(await ev('mux.open && mux.scrollWidth<=mux.clientWidth+1'))
    }
    await click('openPsql')
    await idle()
    console.log(await ev('mux.innerText.slice(0,520)'))
    await checkWindow('psql')
    assert.match(await ev('mux.innerText'), /PostgreSQL 19.*WASM/)
    assert.match(await last(), /orders_id_seq/)
    if (gate) {
      await hit('.muxChecks button:nth-child(1)')
      await idle()
      assert.match(await ev('mux.innerText'), /0\n\(1 row\)/)
      await hit('.muxChecks button:nth-child(3)')
      await idle()
      assert.match(await ev('mux.innerText'), /9999/)
      await checkWindow('gate')
      await click('muxBack')
      assert.ok(await ev('!!panel.querySelector(\'[data-op=query][data-n="2"][aria-pressed=true]\')'))
      await hit('[data-op=release]')
      await until(is('notes'))
    } else {
      await typeLine('\\d orders')
      assert.match(await last(), /orders_pkey/)
      await typeLine('SELECT version();')
      assert.match(await last(), /PostgreSQL 19.*wasm32/)
      await typeLine('select pg_is_in_recovery();')
      assert.match(await last(), /pg_is_in_recovery\s+[-]+\s+f/)
      await typeLine(
        'BEGIN; CREATE TABLE trial(a int); INSERT INTO trial VALUES(21); SELECT a * 2 FROM trial;',
      )
      assert.match(await last(), /42/)
      await typeLine('ROLLBACK;')
      await typeLine('SELECT * FROM trial;')
      assert.match(await last(), /42P01/)
      await typeLine('SELEC 42')
      assert.match(await last(), /42601/)
      await typeLine('\\x')
      await typeLine('SHOW wal_level;')
      assert.match(await last(), /wal_level\s+\| replica/)
      await typeLine('SELECT 12345;')
      assert.match(await last(), /\| 12345/)
      await click('muxCase')
      assert.match(await last(), /logical/)
      await hit('.muxChecks button:nth-child(2)')
      assert.match(await last(), /7D2/)
      await checkWindow('id')
      if (finger) await click('muxSh')
      else
        await ev(
          "dispatchEvent(new KeyboardEvent('keydown',{code:'KeyB',ctrlKey:true}));dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'}))",
        )
      await idle()
      console.log(await ev('mux.innerText.slice(0,500)'))
      assert.match(await last(), /18\.7/)
      await typeLine('ls')
      assert.match(await last(), /README/)
      await typeLine('cat "$PGDATA/PG_VERSION" | grep 18')
      assert.match(await last(), /\n18/)
      await typeLine('pg_createsubscriber --versio')
      assert.match(await last(), /hint:[\s\S]*exit 1/i)
      await typeLine('echo $?')
      assert.match(await last(), /\n1/)
      await typeLine('pg_createsubscriber')
      assert.match(await last(), /no subscriber data directory specified/)
      await checkWindow('shell')
      await typeLine('wrongcommand')
      assert.match(await last(), /command not found/)
      await typeLine('systemctl status postgresql')
      assert.match(await last(), /inactive/)
      await typeLine('patronictl list')
      assert.match(await last(), /Leader/)
      await click('muxPsql')
      assert.match(await last(), /\| 12345/)
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        code: 'Escape',
        key: 'Escape',
        windowsVirtualKeyCode: 27,
      })
      await send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        code: 'Escape',
        key: 'Escape',
        windowsVirtualKeyCode: 27,
      })
      await until('!mux.open')
      assert.equal(await ev('document.body.dataset.mode'), 'terminal')
      assert.ok(await ev("!panel.querySelector('[data-op=select][aria-pressed=true]')"))
      const spare = await ev(
        '[...panel.querySelectorAll("[data-op=select]")].findIndex(b=>b.textContent.includes("7D2"))',
      )
      await op('select', spare)
      await op('toggle', 0)
      await click('openSh')
      await idle()
      await hit('.muxChecks button:first-child')
      await idle()
      console.log(await last())
      assert.match(await ev('mux.innerText'), /Green passed/)
      await typeLine('echo $?')
      await checkWindow('dryrun')
      await click('muxBack')
      assert.ok(await ev('!!document.getElementById("dryResult")'))
      await op('convert', 18)
      await shot('converted')
      await click('openSh')
      await idle()
      await checkWindow('upgrade')
      assert.ok(await ev('mux.innerText.includes("Upgrade tool")'))
      await click('muxBack')
    }
    assert.ok(!logs.some((l) => /EXCEPTION|\[error\]/i.test(l)))
    console.log('tmux console workflow passed')
    return
  }

  assert.equal(await ev('document.body.dataset.inspect'), 'flow')
  const index = await ev(
    '[...panel.querySelectorAll("[data-op=select]")].findIndex(b=>b.textContent.includes("physical · 7D2"))',
  )
  const spare = async (i) => {
    if (finger || direct) await op('select', i)
    else {
      await key('Digit' + (i + 1))
      await key('Digit' + (i + 1), 'keyup')
    }
  }
  await spare((index + 1) % 3)
  await shot('miss')
  assert.equal(await ev('document.body.dataset.inspect'), 'rejected')
  await spare(index)
  await shot('match')
  assert.equal(await ev('document.body.dataset.inspect'), 'ready')
  await op('toggle', 0)
  await op('preflight')
  await shot('dry')
  await op('convert', 18)
  await shot('convert')
  assert.equal(await ev('document.body.dataset.inspect'), 'wait')
  for (const n of [1, 2]) {
    const rect =
      'panel.querySelector(\'[data-op="toggle"][data-n="' + n + '"]\').getBoundingClientRect().top'
    await ev('panel.scrollTop=panel.scrollHeight')
    const y = await ev(rect)
    const scroll = await ev('panel.scrollTop')
    await op('toggle', n)
    console.log('toggle', n, scroll, await ev('panel.scrollTop'), y, await ev(rect))
    assert.ok(Math.abs(y - (await ev(rect))) < 2)
  }
  await op('upgrade')
  await shot('upgrade')
  assert.equal(await ev('document.body.dataset.inspect'), 'verified')
  assert.match(await ev('panel.innerText'), /GiB/)
  await hit('#panel .actions button')
  await sleep(300)
  await snap('street2')
  assert.ok(await ev('!document.body.dataset.inspect'))
  assert.equal(await ev('window.lockRequests'), 0)
  assert.ok(await ev('!document.pointerLockElement'))
  await send('Page.reload')
  await sleep(300)
  await until(title)
  await click('lab')
  await shot('lab')
  for (const [route, size] of Object.entries({ rush: 3, recovery: 3, classic: 5, pg19: 5 })) {
    await hit('[data-lab="' + route + '"]')
    assert.equal(await ev("panel.querySelectorAll('.labResult').length"), size)
  }
  await hit('.labResult summary')
  await shot('evidence')
  await key('Escape')
  await key('Escape', 'keyup')
  await key('Escape')
  await key('Escape', 'keyup')
  assert.equal(await ev('document.body.dataset.mode'), 'menu')
  err()
  assert.ok(!logs.some((l) => l.startsWith('[error]') || l.includes('EXCEPTION')))
}
