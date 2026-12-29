import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, beforeEach, expect, it } from 'vitest'

const script = fileURLToPath(new URL('../ops/heartbeat/check.sh', import.meta.url))

let server: Server
let base: string
let dir: string
let answer: { status: number; body: string }
let sent: string[]
let telegramUp: boolean

beforeEach(async () => {
  sent = []
  telegramUp = true
  dir = mkdtempSync(join(tmpdir(), 'heartbeat-'))
  server = createServer((request, response) => {
    if (request.url === '/api/heartbeat') {
      response.writeHead(answer.status).end(answer.body)
      return
    }
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
    })
    request.on('end', () => {
      if (telegramUp) sent.push(decodeURIComponent(body.replaceAll('+', ' ')))
      response.writeHead(telegramUp ? 200 : 502).end('{}')
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterEach(() => {
  server.close()
  rmSync(dir, { recursive: true, force: true })
})

const age = (seconds: number | null) => {
  answer = { status: 200, body: JSON.stringify({ lastRunAt: null, ageSeconds: seconds }) }
}
const check = () =>
  promisify(execFile)('sh', [script], {
    env: {
      PATH: process.env.PATH,
      HQ_URL: base,
      TELEGRAM_API: base,
      TELEGRAM_BOT_TOKEN: 'token',
      TELEGRAM_CHAT_ID: '42',
      STATE_DIRECTORY: dir,
    },
  })

it('stays quiet while hq runs', async () => {
  age(120)
  await check()
  expect(sent).toEqual([])
})

it('reports a silent hq once, and once when it is back', async () => {
  age(1000)
  await check()
  await check()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toContain('chat_id=42')
  expect(sent[0]).toContain('tidak berjalan')
  age(30)
  await check()
  await check()
  expect(sent).toHaveLength(2)
  expect(sent[1]).toContain('berjalan lagi')
})

it('waits 15 minutes before it reports a hq it cannot reach', async () => {
  answer = { status: 500, body: '' }
  await check()
  expect(sent).toEqual([])
  writeFileSync(join(dir, 'unreachable-since'), String(Math.floor(Date.now() / 1000) - 901))
  await check()
  expect(sent).toHaveLength(1)
})

it('tries again when Telegram did not take the message', async () => {
  age(null)
  telegramUp = false
  await expect(check()).rejects.toThrow()
  expect(existsSync(join(dir, 'reported'))).toBe(false)
  telegramUp = true
  await check()
  expect(sent).toHaveLength(1)
})
