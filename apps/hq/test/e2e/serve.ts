/**
 * The built app on a fresh local database with one owner, made by the project's own scripts.
 *
 *   bun test/e2e/serve.ts <port> server    everything answers, for server.spec.ts
 *   bun test/e2e/serve.ts <port> screens   the sign-in is real; what the screens read is taken
 *                                          away, so the browser asks again and the test answers
 *   bun test/e2e/serve.ts <port> empty     the first day, to look at
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATABASE } from '../../../../packages/db/src/database'
import { E2E_DIR, OWNER, OWNER_FILE } from './owner'

const [port = '4174', kind = 'screens'] = process.argv.slice(2)
const app = join(import.meta.dirname, '../..')
const state = join(E2E_DIR, 'state')
rmSync(E2E_DIR, { recursive: true, force: true })
mkdirSync(state, { recursive: true })

const env = {
  ...process.env,
  HQ_STATE: state,
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
  OWNER_NAME: OWNER.name,
  OWNER_EMAIL: OWNER.email,
  OWNER_PASSWORD: OWNER.password,
}

function run(command: string, args: string[], cwd = app): string {
  const { status, stdout, stderr } = spawnSync(command, args, { cwd, env, encoding: 'utf8' })
  if (status !== 0) throw new Error(`${args.slice(0, 5).join(' ')}\n${stdout}\n${stderr}`)
  return stdout
}

const sql = (text: string, ...params: string[]) =>
  run('bunx', [
    ...['--no-install', 'cf', 'd1', 'raw', DATABASE.id, '--quiet', '--local'],
    ...['--persist-to', state, '--batch', JSON.stringify([{ sql: text, params }])],
  ])

run('bun', ['scripts/migrate-local.ts', '--persist-to', state], join(app, '../../packages/db'))
const printed = run('bun', ['scripts/create-owner.ts', '--local', '--persist-to', state])
const [, codes = ''] = printed.split('Each one works once.')
writeFileSync(
  OWNER_FILE,
  JSON.stringify({
    totpUri: printed.match(/otpauth:\S+/)?.[0],
    recoveryCodes: codes.trim().split(/\s+/),
  }),
)

if (kind === 'screens') {
  for (const table of ['alerts', 'stories', 'site_visits_daily']) {
    sql(`alter table ${table} rename to ${table}_away`)
  }
}

if (kind === 'server') {
  const now = Date.now()
  const at = (minutesAgo: number) => String(now - minutesAgo * 60_000)
  sql(
    'insert into health_checks (app, checked_at, ok, status_code, error) values (?, ?, 0, 503, ?)',
    ...['catatkerja', at(1), 'HTTP 503'],
  )
  sql(
    'insert into events (id, kind, app, at) values (?, ?, ?, ?)',
    ...['evt_e2e', 'down', 'catatkerja', at(12)],
  )
  sql(
    'insert into alerts (id, key, kind, app, title, detail, opened_at, sent_at, push_sent_at, alerted_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ...['alr_e2e', 'down:catatkerja', 'server_down', 'catatkerja', 'CatatKerja mati', 'HTTP 503'],
    ...[at(12), at(11), at(11), at(11)],
  )
  sql(
    'insert into stories (id, text, name, contact, locale, state, idempotency_key, request_hash, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ...['sty_e2e', 'Butuh stok yang nyambung antar cabang.', 'Toko Contoh', '6281200000001'],
    ...['id', 'new', 'e2e-1', 'e2e-1', at(5)],
  )
}

const server = spawn('bun', ['run', 'preview', '--port', port, '--strictPort'], {
  cwd: app,
  env,
  stdio: 'inherit',
})
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.kill(signal))
server.on('exit', (code) => process.exit(code ?? 0))
