/**
 * The outside check of bbserver (`ops/heartbeat/check.sh`) against a local hq, with a stub in place
 * of Telegram. hq's cron is run with the time it would have had, so no test waits 15 minutes.
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Miniflare } from 'miniflare'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { PORTS, prepareHq, ROOT, type Secrets, secret, startHq } from './stack'

const DIR = mkdtempSync(join(process.env.E2E_DIR ?? '/nonexistent', 'heartbeat-'))
const TELEGRAM_PORT = 5373
const secrets: Secrets = {
  catatkerja: secret(),
  catatsaldo: secret(),
  hqAuth: secret(),
  kerjaAuth: secret(),
  saldoAuth: secret(),
}
const sent: string[] = []
let telegram: Server
let hq: Miniflare | null = null

beforeAll(async () => {
  prepareHq(DIR, secrets)
  hq = await startHq(DIR, secrets)
  telegram = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
    })
    request.on('end', () => {
      sent.push(new URLSearchParams(body).get('text') ?? '')
      response.end('{}')
    })
  })
  await new Promise<void>((done) => telegram.listen(TELEGRAM_PORT, '127.0.0.1', done))
})
afterAll(async () => {
  telegram?.close()
  await hq?.dispose()
})

/** hq's cron, as if it ran so many minutes ago. */
async function cron(minutesAgo: number) {
  const worker = await (hq as Miniflare).getWorker()
  await worker.scheduled({ scheduledTime: new Date(Date.now() - minutesAgo * 60_000) })
}

/** One run of the timer's script; returns the messages it sent. */
async function check() {
  const before = sent.length
  const shell = existsSync('/bin/dash') ? '/bin/dash' : 'sh'
  await promisify(execFile)(shell, [join(ROOT, 'ops/heartbeat/check.sh')], {
    env: {
      PATH: process.env.PATH,
      HQ_URL: `http://127.0.0.1:${PORTS.hq}`,
      TELEGRAM_API: `http://127.0.0.1:${TELEGRAM_PORT}`,
      TELEGRAM_BOT_TOKEN: 'stub',
      TELEGRAM_CHAT_ID: '1',
      STATE_DIRECTORY: DIR,
    },
  })
  return sent.slice(before)
}

it('stays quiet while hq runs its jobs', async () => {
  await cron(0)
  expect(await check()).toEqual([])
  expect(await check()).toEqual([])
})

it('reports a cron that has not run for 15 minutes once, and its return once', async () => {
  await cron(14)
  expect(await check()).toEqual([])
  await cron(20)
  expect(await check()).toEqual([expect.stringContaining('tidak berjalan sejak 20 menit')])
  expect(await check()).toEqual([])
  await cron(0)
  expect(await check()).toEqual([expect.stringContaining('berjalan lagi')])
  expect(await check()).toEqual([])
})

it('reports a hq that is down once after 15 minutes, and its return once', async () => {
  await hq?.dispose()
  hq = null
  expect(await check()).toEqual([])
  // The script notes when it first could not reach hq; that note is made 15 minutes older.
  writeFileSync(join(DIR, 'unreachable-since'), String(Math.floor(Date.now() / 1000) - 901))
  expect(await check()).toEqual([expect.stringContaining('tidak bisa dihubungi')])
  expect(await check()).toEqual([])
  hq = await startHq(DIR, secrets)
  await cron(0)
  expect(await check()).toEqual([expect.stringContaining('berjalan lagi')])
  expect(await check()).toEqual([])
})
