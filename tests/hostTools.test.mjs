import test from 'node:test'
import assert from 'node:assert/strict'
import { hostTools } from '../src/hostTools'
import { Attempt } from '../src/attempt'
import { makeRun } from '../src/missions'
import { workstation } from '../src/consoleCases'

function crossing() {
  const r = makeRun('pg19', 0)
  const inspect = (tool, ...argv) => hostTools(workstation(new Attempt('pg19', r)))[tool]({ argv })
  const run = (...args) => inspect('pg_createsubscriber', ...args)
  return { r, inspect, run }
}
test('Green reports option errors and exit status even for an abbreviated version flag', () => {
  const { run } = crossing()
  assert.match(run('--version'), /18\.7\n$/)
  assert.equal(run('-V'), run('--version'))
  const hint = 'pg_createsubscriber: hint: Try "pg_createsubscriber --help" for more information.\n'
  assert.deepEqual(run('--versio'), { exitCode: 1, stderr: hint })
  assert.deepEqual(run(), {
    exitCode: 1,
    stderr: 'pg_createsubscriber: error: no subscriber data directory specified\n' + hint,
  })
  assert.match(run('--unknown').stderr, /unrecognized option/)
  assert.match(run('-D', '/data/green').stderr, /no publisher connection string/)
})
test('the shell cannot perform a real conversion or advance an unfrozen rehearsal', () => {
  const { r, run } = crossing()
  const args = ['-D', '/data/green', '-p', '5433', '-P', 'host=blue dbname=tickets', '-d', 'tickets']
  assert.equal(run(...args, '--dry-run').exitCode, 1)
  r.act(
    'select',
    r.study.targets.findIndex((x) => x.endsWith('7D2')),
  )
  r.act('toggle', 0)
  assert.equal(run(...args).exitCode, 1)
  assert.match(run(...args, '--dry-run'), /physical standby/)
  assert.equal(r.study.dryRun, false)
  assert.equal(r.study.step, 0)
})
test('service commands never mutate the scenario', () => {
  const { r, inspect } = crossing()
  assert.equal(inspect('systemctl', 'is-active', 'postgresql').exitCode, 3)
  assert.equal(inspect('systemctl', 'start', 'postgresql').exitCode, 1)
  assert.match(inspect('patronictl', 'list'), /blue +Leader/)
  assert.equal(inspect('patronictl', 'switchover').exitCode, 1)
  assert.equal(r.misses, 0)
})
