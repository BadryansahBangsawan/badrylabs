/**
 * The three Workers as they are built, each in a local runtime of its own with a local database:
 * CatatKerja, CatatSaldo and hq. hq reaches an app through a relay, so that a test can cut the
 * connection in the middle of a call.
 *
 * Nothing can reach Cloudflare or anything else: no command takes `--remote`, the tools run with an
 * empty home (no login) and no token, and every request a Worker sends out is answered here.
 */
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { connect, createServer, type Server, type Socket } from 'node:net'
import { join } from 'node:path'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'
import { DATABASE } from '../../packages/db/src/database'

export const ROOT = join(import.meta.dirname, '../..')
export const PORTS = { catatkerja: 5370, catatsaldo: 5371, hq: 5372 }
const RELAYS = { catatkerja: 5373, catatsaldo: 5374 }
export type AppSlug = 'catatkerja' | 'catatsaldo'

export const OWNER = {
  name: 'Pemilik E2E',
  email: 'owner@e2e.test',
  password: 'kata-sandi-khusus-e2e',
}

const secret = () => randomBytes(32).toString('hex')

export interface Secrets {
  catatkerja: string
  catatsaldo: string
  hqAuth: string
  kerjaAuth: string
  saldoAuth: string
}

/** An environment in which no tool finds a Cloudflare login. */
function offline(dir: string, extra: Record<string, string> = {}) {
  const home = join(dir, 'home')
  mkdirSync(home, { recursive: true })
  const clean = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(CLOUDFLARE|CF)_/.test(name)),
  )
  return {
    ...clean,
    HOME: home,
    XDG_CONFIG_HOME: home,
    CI: '1',
    CF_SEND_TELEMETRY: 'false',
    WRANGLER_SEND_METRICS: 'false',
    CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
    ...extra,
  }
}

export function run(dir: string, command: string, args: string[], cwd: string, extra = {}) {
  if (args.includes('--remote')) throw new Error('The end-to-end run never touches a remote.')
  const done = spawnSync(command, args, {
    cwd,
    env: offline(dir, extra),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (done.status !== 0) {
    throw new Error(`${command} ${args.slice(0, 4).join(' ')}\n${done.stdout}\n${done.stderr}`)
  }
  return done.stdout
}

export interface Repos {
  catatkerja: string
  catatsaldo: string
}

const APPS = {
  catatkerja: { folder: 'workers/api', database: 'catatkerja-db' },
  catatsaldo: { folder: 'server', database: 'catatsaldo-shared' },
}

/** Bundles one app with its own tool and gives its local database its own migrations. */
function prepareApp(dir: string, repos: Repos, slug: AppSlug) {
  const { folder, database } = APPS[slug]
  const cwd = join(repos[slug], folder)
  const wrangler = join(cwd, 'node_modules/.bin/wrangler')
  const out = join(dir, slug, 'bundle')
  const state = join(dir, slug, 'state')
  run(dir, wrangler, ['deploy', '--dry-run', '--outdir', out], cwd)
  run(dir, wrangler, ['d1', 'migrations', 'apply', database, '--local', '--persist-to', state], cwd)
}

/** Both apps and hq, ready to start; returns the address for the owner's authenticator app. */
export function prepare(dir: string, repos: Repos, secrets: Secrets) {
  prepareApp(dir, repos, 'catatkerja')
  prepareApp(dir, repos, 'catatsaldo')
  return prepareHq(dir, secrets)
}

/** Builds hq and fills its local database with the migrations and one owner. */
export function prepareHq(dir: string, secrets: Secrets) {
  const hq = join(ROOT, 'apps/hq')
  run(dir, 'bun', ['run', 'build'], hq)
  const state = join(dir, 'hq/state')
  run(dir, 'bun', ['scripts/migrate-local.ts', '--persist-to', state], join(ROOT, 'packages/db'))
  const printed = run(
    dir,
    'bun',
    ['scripts/create-owner.ts', '--local', '--persist-to', state],
    hq,
    {
      BETTER_AUTH_SECRET: secrets.hqAuth,
      OWNER_NAME: OWNER.name,
      OWNER_EMAIL: OWNER.email,
      OWNER_PASSWORD: OWNER.password,
    },
  )
  const totpUri = printed.match(/otpauth:\S+/)?.[0]
  if (!totpUri) throw new Error('create-owner printed no authenticator address')
  writeFileSync(join(dir, 'totp-uri'), totpUri)
  return totpUri
}

/** Every file of a bundle as a module, the entry first. */
function modulesOf(bundle: string) {
  const files = readdirSync(bundle, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.js') || file.endsWith('.wasm'))
    .sort((a, b) => Number(b === 'index.js') - Number(a === 'index.js'))
  return files.map((file) => ({
    type: file.endsWith('.wasm') ? 'CompiledWasm' : 'ESModule',
    path: join(bundle, file),
  }))
}

const blocked = () => new Response('No network in the end-to-end run.', { status: 599 })

/** One Worker, described the way Miniflare 4 took it. */
function start(options: Record<string, unknown>) {
  return new Miniflare(
    convertV4MiniflareOptions({
      host: '127.0.0.1',
      outboundService: blocked as never,
      ...options,
    } as never),
  )
}

export async function startApp(dir: string, repos: Repos, slug: AppSlug, secrets: Secrets) {
  const config = APPS[slug]
  const bundle = join(dir, slug, 'bundle')
  const wrangler = readFileSync(join(repos[slug], config.folder, 'wrangler.jsonc'), 'utf8')
  const id = wrangler.match(/"database_id":\s*"([^"]+)"/)?.[1]
  const date = wrangler.match(/"compatibility_date":\s*"([^"]+)"/)?.[1]
  if (!id || !date) throw new Error(`${slug}: no database id or compatibility date`)
  const shared = {
    name: `${slug}-api`,
    port: PORTS[slug],
    compatibilityDate: date,
    compatibilityFlags: ['nodejs_compat'],
    modulesRoot: bundle,
    modules: modulesOf(bundle),
    d1Databases: { DB: id },
    // Where `wrangler --persist-to` puts them.
    resourcePersistencePath: join(dir, slug, 'state/v3'),
    email: { send_email: [{ name: 'EMAIL' }] },
  }
  const worker =
    slug === 'catatkerja'
      ? start({
          ...shared,
          r2Buckets: { MEDIA: 'catatkerja-media' },
          bindings: {
            BETTER_AUTH_SECRET: secrets.kerjaAuth,
            BETTER_AUTH_URL: `http://127.0.0.1:${PORTS.catatkerja}`,
            CORS_ORIGINS: 'http://localhost:1420',
            MAIL_FROM: 'noreply@e2e.test',
            OPS_API_SECRET: secrets.catatkerja,
          },
        })
      : start({
          ...shared,
          r2Buckets: { BACKUPS: 'catatsaldo-backup' },
          bindings: {
            BETTER_AUTH_SECRET: secrets.saldoAuth,
            BETTER_AUTH_URL: `http://127.0.0.1:${PORTS.catatsaldo}`,
            ALLOWED_ORIGINS: 'https://catatsaldo.badry.engineer',
            EMAIL_FROM: 'kode@e2e.test',
            GOOGLE_CLIENT_ID: 'e2e',
            GOOGLE_CLIENT_SECRET: 'e2e',
            INVITE_CODE_PEPPER: 'e2e-pepper',
            OPS_SECRET: secrets.catatsaldo,
          },
        })
  await worker.ready
  return worker
}

export async function startHq(dir: string, secrets: Secrets) {
  const bundle = join(ROOT, 'apps/hq/.cloudflare/output/v1/workers/default/bundle')
  const worker = start({
    name: 'badrylabs-hq',
    port: PORTS.hq,
    compatibilityDate: '2026-08-15',
    compatibilityFlags: ['nodejs_compat'],
    modulesRoot: bundle,
    modules: modulesOf(bundle),
    d1Databases: { DB: DATABASE.id },
    resourcePersistencePath: join(dir, 'hq/state/v3'),
    r2Buckets: { BACKUPS: 'badrylabs-backup' },
    kvNamespaces: { SNAPSHOT: 'badrylabs-site-snapshot' },
    queueProducers: { ALERTS: 'badrylabs-alerts' },
    queueConsumers: { 'badrylabs-alerts': { maxBatchTimeout: 1 } },
    serviceBindings: {
      CATATKERJA: { external: { address: `127.0.0.1:${RELAYS.catatkerja}`, http: {} } },
      CATATSALDO: { external: { address: `127.0.0.1:${RELAYS.catatsaldo}`, http: {} } },
    },
    bindings: {
      BETTER_AUTH_SECRET: secrets.hqAuth,
      CATATKERJA_OPS_SECRET: secrets.catatkerja,
      CATATSALDO_OPS_SECRET: secrets.catatsaldo,
    },
  })
  await worker.ready
  return worker
}

export interface Relay {
  /** Actions that left hq for the app. */
  actions: () => number
  /** The next answer to an action is lost: the app has done it, hq hears nothing. */
  cutNextAnswer: () => Promise<void>
  close: () => Promise<void>
}

export async function startRelay(slug: AppSlug): Promise<Relay> {
  let actions = 0
  let cut: (() => void) | null = null
  const open = new Set<Socket>()
  const server: Server = createServer((from) => {
    const to = connect(PORTS[slug], '127.0.0.1')
    let asked = false
    for (const socket of [from, to]) {
      open.add(socket)
      socket.on('close', () => open.delete(socket))
      socket.on('error', () => {
        from.destroy()
        to.destroy()
      })
    }
    from.on('data', (data) => {
      asked = data.toString('latin1').startsWith('POST /api/ops/v1/actions')
      if (asked) actions += 1
      to.write(data)
    })
    to.on('data', (data) => {
      if (asked && cut) {
        from.destroy()
        to.destroy()
        cut()
        cut = null
        return
      }
      from.write(data)
    })
    from.on('end', () => to.end())
    to.on('end', () => from.end())
  })
  await new Promise<void>((done) => server.listen(RELAYS[slug], '127.0.0.1', done))
  return {
    actions: () => actions,
    cutNextAnswer: () => new Promise<void>((done) => (cut = done)),
    close: () =>
      new Promise<void>((done) => {
        for (const socket of open) socket.destroy()
        server.close(() => done())
      }),
  }
}

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
export { secret }
