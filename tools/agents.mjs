// Optional local-only launcher. No API endpoint is present on GitHub Pages.
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const port = 5197
const host = '127.0.0.1'
export const origin = 'http://' + host + ':' + port

export function invocation(provider, prompt) {
  switch (provider) {
    case 'Claude Code':
      return [
        'claude',
        [
          '--print',
          '--restricted',
          '--tools',
          '',
          '--strict-mcp-config',
          '--no-session-persistence',
          '--output-format',
          'text',
        ],
        prompt,
      ]
    case 'Codex':
      return [
        'codex',
        [
          'exec',
          '--ephemeral',
          '--skip-git-repo-check',
          '--sandbox',
          'read-only',
          '--ignore-user-config',
          '--color',
          'never',
          '-',
        ],
        prompt,
      ]
    case 'agy':
      return [
        'agy',
        ['--mode', 'plan', '--sandbox', '--disable-slash-commands', '--print-timeout', '90s', '-p', prompt],
        '',
      ]
    default:
      throw Error('Unknown agent')
  }
}

export async function ask(provider, prompt, signal, launch = spawn) {
  const [cmd, args, stdin] = invocation(provider, prompt)
  const dir = await mkdtemp(join(tmpdir(), 'nightshift-consult-'))
  try {
    return await new Promise((resolve, reject) => {
      const child = launch(cmd, args, {
        cwd: dir,
        stdio: ['pipe', 'pipe', 'ignore'],
        shell: false,
        timeout: 100000,
        signal,
      })
      let output = ''
      child.on('error', reject)
      child.stdin.on('error', () => {}) // A missing executable may close the pipe first.
      child.stdin.end(stdin)
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (s) => {
        output += s
        if (output.length > 32000) child.kill()
      })
      child.on('close', (code) => {
        if (code !== 0 || !output.trim() || output.length > 32000) return reject(Error('No usable reply'))
        resolve(output.trim().slice(0, 5000))
      })
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

export function crewEndpoint(run = ask) {
  let busy = false
  return async function handle(req, res, next) {
    if (req.url !== '/_crew') return next()
    function send(status, body) {
      if (res.destroyed) return
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    if (
      req.method !== 'POST' ||
      req.headers.origin !== origin ||
      req.headers.host !== host + ':' + port ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, { error: 'Open the local game first.' })
    if (busy) return send(409, { error: 'An agent is already on this line.' })
    let data
    try {
      req.setEncoding('utf8')
      let body = ''
      for await (const part of req) {
        body += part
        if (body.length > 16000) return send(413, { error: 'Brief too long.' })
      }
      data = JSON.parse(body)
      if (
        typeof data?.prompt !== 'string' ||
        !data.prompt.startsWith('You are a PostgreSQL tutor in the fictional Night Shift game.') ||
        data.prompt.length > 7200
      )
        throw Error()
      invocation(data.provider, data.prompt)
    } catch {
      return send(400, { error: 'Invalid review request.' })
    }
    if (busy) return send(409, { error: 'An agent is already on this line.' })
    const controller = new AbortController()
    res.once('close', () => controller.abort())
    busy = true
    try {
      const reply = await run(data.provider, data.prompt, controller.signal)
      send(200, { reply })
    } catch {
      send(503, {
        error:
          data.provider +
          ' did not return a reply. Check its installation, sign-in and quota or try a different agent.',
      })
    } finally {
      busy = false
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pkg = 'vite'
  const { createServer } = await import(pkg)
  const server = await createServer({
    configFile: false,
    cacheDir: 'node_modules/.vite-agents',
    optimizeDeps: { entries: ['index.html'] },
    server: {
      host,
      port,
      strictPort: true,
      cors: false,
      headers: { 'Content-Security-Policy': "frame-ancestors 'none'" },
    },
    plugins: [
      {
        name: 'nightshift-crew',
        configureServer(s) {
          s.middlewares.use(crewEndpoint())
        },
      },
    ],
  })
  await server.listen()
  server.printUrls()
  console.log(
    'AI desk enabled for this local game. Each Ask uses the selected CLI account. Press Ctrl+C to stop.',
  )
}
