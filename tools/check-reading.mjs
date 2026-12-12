// Optional online check. Use the same reference lists the player actually sees.
// A live page is necessary but not sufficient evidence for an editorial claim.
import { reading } from '../src/reading.ts'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const request = promisify(execFile)
const links = new Set(
  Object.values(reading)
    .flat(2)
    .map(([, , url]) => url),
)
const pending = [...links]
const pages = new Map()
async function check(link) {
  const url = new URL(link)
  const anchor = url.hash.slice(1)
  url.hash = ''
  const source = url.hostname === 'github.com' && url.pathname.includes('/blob/')
  if (source) {
    url.hostname = 'raw.githubusercontent.com'
    url.pathname = url.pathname.replace('/blob/', '/')
  }
  const address = url.href
  if (!pages.has(address))
    pages.set(
      address,
      request('curl', ['-fsSL', '--max-time', '30', '--retry', '2', '--proto', '=https', address], {
        maxBuffer: 8 * 1024 * 1024,
      }),
    )
  const { stdout: body } = await pages.get(address)
  if (source) {
    const lines = body.split('\n')
    const line = Number(anchor.slice(1))
    if (!/^L[1-9]\d*$/.test(anchor) || lines.length < line || body.includes('<!DOCTYPE html>'))
      throw Error('Missing source line')
    return lines
      .slice(line - 1, line + 2)
      .join(' ')
      .trim()
      .slice(0, 130)
  }
  if (anchor && !['id', 'name'].some((key) => body.includes(key + '="' + anchor + '"')))
    throw Error('Missing fragment')
  const title = body
    .match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]
    ?.trim()
    .replace(/\s+/g, ' ')
  if (!title || /page not found|just a moment|^404\b|access denied/i.test(title))
    throw Error(title || 'Missing title')
  return title.slice(0, 135)
}
let failed = 0
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (pending.length) {
      const link = pending.shift()
      try {
        console.log('OK', link, await check(link))
      } catch (error) {
        console.error('CHECK', link, error.stderr?.trim() || error.message)
        failed++
      }
    }
  }),
)
console.log(links.size + ' references, ' + failed + ' need review')
if (failed) process.exitCode = 1
