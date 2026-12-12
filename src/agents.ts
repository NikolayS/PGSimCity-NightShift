// The public build can use the browser's own model. Named command-line
// agents only run on the explicitly started local game server.
import type { Provider } from './consult'
export type Availability = 'unavailable' | 'available' | 'downloading' | 'downloadable'
interface Model {
  availability(options: object): Promise<Availability>
  create(options: object): Promise<{
    prompt(text: string, options: { signal: AbortSignal }): Promise<string>
    destroy(): void
  }>
}
const language = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}
function model() {
  return (globalThis as { LanguageModel?: Model }).LanguageModel
}
export async function availability(): Promise<Availability> {
  try {
    return (await model()?.availability(language)) ?? 'unavailable'
  } catch {
    return 'unavailable'
  }
}
export async function localReply(prompt: string, signal: AbortSignal, progress: (s: string) => void) {
  const api = model()
  if (!api) throw Error('No browser model here. Choose a coding agent to take a copy of the brief.')
  const session = await api.create({
    ...language,
    signal,
    monitor(m: EventTarget) {
      m.addEventListener('downloadprogress', (e) => {
        if (!signal.aborted)
          progress('Downloading browser model · ' + Math.round((e as ProgressEvent).loaded * 100) + '%')
      })
    },
  })
  try {
    signal.throwIfAborted()
    progress('Reading the incident…')
    return await session.prompt(prompt, { signal })
  } finally {
    session.destroy()
  }
}
export const withCLI = () => location.origin === 'http://127.0.0.1:5197' && import.meta.env.DEV
export async function cliReply(provider: Provider, prompt: string, signal: AbortSignal) {
  if (!withCLI()) throw Error('Open the local game to run a CLI.')
  const res = await fetch('/_crew', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, prompt }),
    signal,
    redirect: 'error',
  })
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error('Start the local game with npm run agents.')
  const data = await res.json()
  if (!res.ok) throw Error(data.error ?? 'Agent unavailable.')
  return String(data.reply ?? '')
}
