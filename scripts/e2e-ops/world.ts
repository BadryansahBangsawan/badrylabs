/** The running stack of one test file, with invented people and businesses. */
import { createHmac } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import type { Miniflare } from 'miniflare'
import { totp } from '../../apps/hq/test/totp'
import {
  type AppSlug,
  OWNER,
  PORTS,
  prepare,
  type Relay,
  type Repos,
  type Secrets,
  secret,
  startApp,
  startHq,
  startRelay,
} from './stack'

export type D1 = Awaited<ReturnType<Miniflare['getD1Database']>>

const RUN_DIR = process.env.E2E_DIR ?? ''
export const REPOS: Repos = {
  catatkerja: process.env.CATATKERJA_DIR ?? '',
  catatsaldo: process.env.CATATSALDO_DIR ?? '',
}
if (!RUN_DIR || !REPOS.catatkerja) throw new Error('Run these with `bun run e2e:ops`.')

export const origin = (name: keyof typeof PORTS) => `http://127.0.0.1:${PORTS[name]}`
const PASSWORD = 'kata-sandi-e2e-123'
let caller = 0

export async function json<T = Record<string, unknown>>(response: Response) {
  return (await response.json()) as T
}

/** A call to an app itself, past hq. Each gets an address of its own, as far as limits go. */
export function app(slug: AppSlug, path: string, init: RequestInit & { token?: string } = {}) {
  const { token, headers, ...rest } = init
  caller += 1
  return fetch(`${origin(slug)}${path}`, {
    ...rest,
    headers: {
      'content-type': 'application/json',
      origin: origin(slug),
      'cf-connecting-ip': `198.18.${caller >> 8}.${caller % 256}`,
      ...(token && { authorization: `Bearer ${token}` }),
      ...(headers as Record<string, string>),
    },
  })
}

export interface Login {
  id: string
  token: string
  email: string
  name: string
}

async function created(response: Response, status: number) {
  if (response.status !== status) {
    throw new Error(`${response.url}: ${response.status} ${await response.text()}`)
  }
  return response
}

export async function signUp(name: string, email: string): Promise<Login> {
  const body = JSON.stringify({ name, email, password: PASSWORD })
  const response = await created(
    await app('catatkerja', '/api/auth/sign-up/email', { method: 'POST', body }),
    200,
  )
  const { user } = await json<{ user: { id: string } }>(response)
  return { id: user.id, token: response.headers.get('set-auth-token') ?? '', email, name }
}

export const signIn = (email: string) =>
  app('catatkerja', '/api/auth/sign-in/email', {
    method: 'POST',
    body: JSON.stringify({ email, password: PASSWORD }),
  })

/** A business made through CatatKerja itself: its Owner and one mechanic. */
export async function makeUsaha(label: string) {
  const owner = await signUp(`Pemilik ${label}`, `pemilik.${label.toLowerCase()}@e2e.test`)
  const body = JSON.stringify({ name: `Usaha ${label}`, timezone: 'Asia/Jakarta' })
  const made = await created(
    await app('catatkerja', '/api/organizations', { method: 'POST', token: owner.token, body }),
    201,
  )
  const { organization } = await json<{ organization: { id: string; name: string } }>(made)
  const email = `mekanik.${label.toLowerCase()}@e2e.test`
  const invited = await created(
    await app('catatkerja', '/api/organizations/current/invites', {
      method: 'POST',
      token: owner.token,
      body: JSON.stringify({ email }),
    }),
    201,
  )
  const { token } = await json<{ token: string }>(invited)
  const staff = await signUp(`Mekanik ${label}`, email)
  await created(
    await app('catatkerja', `/api/invites/${token}/accept`, { method: 'POST', token: staff.token }),
    200,
  )
  return { ...organization, owner, staff }
}

/**
 * An account of CatatSaldo with one signed-in phone. Written to its database, since its sign-in
 * goes through Google or a mailed code; the token is signed as the app signs it.
 */
export async function makeSaldoUser(db: D1, secrets: Secrets, id: string, name: string) {
  const email = `${id}@e2e.test`
  const now = new Date().toISOString()
  const session = `${id}-session-token`
  await db
    .prepare(
      'INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES (?, ?, ?, 1, ?, ?)',
    )
    .bind(id, name, email, now, now)
    .run()
  await db
    .prepare(
      'INSERT INTO session (id, "userId", token, "expiresAt", "createdAt", "updatedAt") VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(`${id}-session`, id, session, new Date(Date.now() + 86_400_000).toISOString(), now, now)
    .run()
  const signature = createHmac('sha256', secrets.saldoAuth).update(session).digest('base64')
  return { id, name, email, token: encodeURIComponent(`${session}.${signature}`) }
}

export async function count(db: D1, sql: string, ...values: unknown[]) {
  const row = await db
    .prepare(sql)
    .bind(...values)
    .first<{ n: number }>()
  return Number(row?.n ?? 0)
}

export async function startWorld() {
  const secrets: Secrets = {
    catatkerja: secret(),
    catatsaldo: secret(),
    hqAuth: secret(),
    kerjaAuth: secret(),
    saldoAuth: secret(),
  }
  // Every file starts on empty databases of its own.
  const DIR = mkdtempSync(join(RUN_DIR, 'world-'))
  const totpUri = prepare(DIR, REPOS, secrets)
  const workers = {
    catatkerja: await startApp(DIR, REPOS, 'catatkerja', secrets),
    catatsaldo: await startApp(DIR, REPOS, 'catatsaldo', secrets),
  }
  const relays: Record<AppSlug, Relay> = {
    catatkerja: await startRelay('catatkerja'),
    catatsaldo: await startRelay('catatsaldo'),
  }
  let hqWorker = await startHq(DIR, secrets)
  const db = {
    catatkerja: await workers.catatkerja.getD1Database('DB'),
    catatsaldo: await workers.catatsaldo.getD1Database('DB'),
    hq: await hqWorker.getD1Database('DB'),
  }
  let bearer = ''

  /** A request of the owner's phone to hq. */
  const hq = (path: string, init: RequestInit = {}) =>
    fetch(`${origin('hq')}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        origin: origin('hq'),
        ...(bearer && { authorization: `Bearer ${bearer}` }),
        ...(init.headers as Record<string, string>),
      },
    })

  /** The second step of the sign-in; the cookies of the first go with it. */
  async function signInOwner() {
    const first = await hq('/api/auth/sign-in/email', {
      method: 'POST',
      body: JSON.stringify({ email: OWNER.email, password: OWNER.password }),
    })
    const cookie = first.headers
      .getSetCookie()
      .map((line) => line.split(';')[0])
      .join('; ')
    const second = await hq('/api/auth/two-factor/verify-totp', {
      method: 'POST',
      headers: { cookie },
      body: JSON.stringify({ code: await totp(totpUri) }),
    })
    bearer = second.headers.get('set-auth-token') ?? ''
    if (!bearer) throw new Error(`hq did not sign in: ${first.status}, ${second.status}`)
  }

  /**
   * The current code of the authenticator app, checked by hq as any other. hq takes each code
   * once, and a new one comes every 30 seconds, so the run forgets which were used instead of
   * waiting. One test keeps that memory and shows that a used code is refused.
   */
  async function code(forget = true) {
    if (forget) await db.hq.prepare("DELETE FROM verification WHERE id LIKE 'totp-used:%'").run()
    return totp(totpUri)
  }

  return {
    secrets,
    db,
    relays,
    workers,
    hq,
    signInOwner,
    code,
    /** hq again on the same database, with other secrets for the apps. */
    async restartHq(changed: Partial<Secrets> = {}) {
      await hqWorker.dispose()
      hqWorker = await startHq(DIR, { ...secrets, ...changed })
      db.hq = await hqWorker.getD1Database('DB')
    },
    hqWorker: () => hqWorker,
    async stopApp(slug: AppSlug) {
      await workers[slug].dispose()
    },
    async restartApp(slug: AppSlug) {
      workers[slug] = await startApp(DIR, REPOS, slug, secrets)
      db[slug] = await workers[slug].getD1Database('DB')
    },
    async stop() {
      await hqWorker.dispose().catch(() => {})
      await Promise.all(Object.values(relays).map((relay) => relay.close()))
      await Promise.all(Object.values(workers).map((worker) => worker.dispose().catch(() => {})))
    },
  }
}

export type World = Awaited<ReturnType<typeof startWorld>>
