import { Bash, initBashkit } from '@everruns/bashkit-wasm'
import binary from '@everruns/bashkit-wasm/bashkit_wasm_bg.wasm?url'
import { failure, report, type Request } from './lab'
import { runtimeFiles, stage } from './runtimeFiles'
import { hostTools } from './hostTools'
let shell: Bash,
  status = 0
onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if ('setup' in data) {
      const w = data.setup
      stage('Bashkit · Loading…')
      const module = await runtimeFiles('Bashkit', stage).compile(binary)
      stage('Bashkit · Preparing files…')
      await initBashkit(module)
      const home = '/home/dba',
        base = '/data/' + w.shellHost
      const files: Record<string, string> = {
        [home + '/README']:
          'Night Shift · ' +
          w.shellHost +
          '\nThis filesystem is disposable. PostgreSQL utilities and service state are simulated.\nTry cat "$PGDATA/PG_VERSION", systemctl status postgresql or psql for the separate SQL lab.\n',
        [home + '/checks.sql']: w.queries.map((q) => q.command).join('\n') + '\n',
        [base + '/PG_VERSION']: w.version + '\n',
        [base + '/postgresql.conf']: 'port = ' + (w.shellHost === 'green' ? 5433 : 5432) + '\n',
      }
      if (w.shell.some((c) => c.label === 'Backups'))
        for (const name of ['A', 'B'])
          files['/backups/' + name + '/README'] = 'Restore drill ' + name + '\n'
      shell = new Bash({
        cwd: home,
        username: 'dba',
        hostname: w.shellHost,
        env: { HOME: home, PGDATA: base, USER: 'dba' },
        files,
        maxCommands: 1000,
        maxLoopIterations: 5000,
        maxMemory: 32000000,
        timeoutMs: 3000,
        customBuiltins: hostTools(w),
      })
      report({ code: 0, output: '', banner: 'Bashkit · WASM' })
      return
    }
    // Bashkit starts each execute() with $? = 0. Preserve the last status
    // between interactive calls as well as within scripts and pipelines.
    if (data.line === 'echo $?') {
      report({ code: 0, output: String(status) })
      status = 0
      return
    }
    const result = await shell.execute(data.line, { capture: 24000 })
    status = result.exitCode
    report({ code: status, output: result.stdout.trimEnd(), stderr: result.stderr.trimEnd() })
  } catch (e) {
    status = 1
    failure(e)
  }
}
