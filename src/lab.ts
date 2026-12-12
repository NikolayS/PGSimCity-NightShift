import type { Puzzle } from './challenge'
import type { Workstation } from './consoleCases'
export type Request = { setup: Workstation } | { line: string; expanded: boolean; verify?: Puzzle }
export type Reply = {
  output: string
  code: number
  stderr?: string
  value?: string
  banner?: string
  verified?: Puzzle['kind']
}
export function report(result: Reply) {
  const clip = (s: string) =>
    s.length <= 24000 ? s : s.slice(0, 24000) + '\n[Display clipped at 24,000 characters]'
  postMessage({ ...result, output: clip(result.output), stderr: result.stderr && clip(result.stderr) })
}
export function failure(e: unknown) {
  const error = e as { message?: string; code?: string; detail?: string; hint?: string; position?: number }
  report({
    code: 1,
    output: '',
    stderr: [
      'ERROR' + (error.code ? ' [' + error.code + ']' : '') + '  ' + (error.message ?? String(e)),
      error.position && 'At character ' + error.position,
      error.detail,
      error.hint && 'HINT  ' + error.hint,
    ]
      .filter(Boolean)
      .join('\n'),
  })
}
