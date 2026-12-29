import { env } from 'cloudflare:workers'
import { ApiError, HistoryPage, OpsActionResult } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { like } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../src/server/api'
import { LIMITS } from '../src/server/control/read'
import { freshDatabase, monitorEnv } from './monitor-env'
import { type Mode, opsApp } from './ops-app'
import { createOwner, ORIGIN, signedIn, totp } from './owner'

let uri: string
let bearer: { authorization: string }
let app: ReturnType<typeof opsApp>
const real = { ...LIMITS }
const db = () => createDb(env.DB)

beforeEach(async () => {
  await freshDatabase()
  uri = (await createOwner()).totpUri
  bearer = (await signedIn(uri)).bearer
  app = opsApp()
  LIMITS.actionMs = 200
})
afterEach(() => {
  Object.assign(LIMITS, real)
  vi.restoreAllMocks()
})

const freeze = { action: 'organization.freeze', organizationId: 'org_1' }
const signOut = { action: 'account.signOut', accountId: 'usr_1' }
const NAME = 'Toko Sinar Pagi'

interface Options {
  key?: string
  code?: string
  name?: string
  slug?: string
  headers?: Record<string, string>
  bindings?: Partial<Env>
}

async function act(action: object, options: Options = {}) {
  const { key = 'key-00000001', slug = 'catatkerja', headers = bearer } = options
  const body = { action, totp: options.code ?? (await totp(uri)), confirmName: options.name }
  const response = await api.request(
    `${ORIGIN}/api/v1/apps/${slug}/actions`,
    {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json', 'idempotency-key': key },
      body: JSON.stringify(body),
    },
    monitorEnv(app as never, options.bindings),
  )
  return { status: response.status, body: await response.json() }
}

const error = (body: unknown) => ApiError.parse(body).error
const rows = () => db().select().from(schema.auditLog)
const codesUsed = async () =>
  (await db().select().from(schema.verification).where(like(schema.verification.id, 'totp-used:%')))
    .length
/** As if the next code were already due. */
const forgetCodes = () =>
  db().delete(schema.verification).where(like(schema.verification.id, 'totp-used:%'))
const wrongCode = async () => ((await totp(uri)) === '000000' ? '111111' : '000000')

describe('an action', () => {
  it('reaches the app with its key, and leaves an audit row without names', async () => {
    const { status, body } = await act(freeze, { name: NAME })
    expect(status).toBe(200)
    expect(OpsActionResult.parse(body)).toEqual({ ok: true, recipients: null })
    expect(app.effects).toEqual([freeze])
    expect(app.sent()[0]?.headers.get('idempotency-key')).toBe('key-00000001')
    const audit = await rows()
    expect(audit).toMatchObject([
      { actor: 'owner', action: freeze.action, app: 'catatkerja', target: 'org_1', result: 'ok' },
    ])
    expect(Date.now() - (audit[0]?.at.getTime() ?? 0)).toBeLessThan(10_000)
    expect(JSON.stringify(audit)).not.toMatch(/Sinar|Rina|contoh\.id/)
  })

  it('is written down before the app is called', async () => {
    app.mode = 'hang'
    const pending = act(signOut)
    await vi.waitFor(() => expect(app.sent()).toHaveLength(1))
    expect(await rows()).toMatchObject([{ action: signOut.action, result: 'pending' }])
    await pending
  })

  it('has one effect and one code check when asked twice at once, and again later', async () => {
    const code = await totp(uri)
    const both = await Promise.all([
      act(freeze, { code, name: NAME }),
      act(freeze, { code, name: NAME }),
    ])
    expect(both.map((answer) => answer.status)).toEqual([200, 200])
    const later = await act(freeze, { code, name: NAME })
    expect(later).toEqual(both[0])
    expect(app.sent()).toHaveLength(1)
    expect(await codesUsed()).toBe(1)
    expect(await rows()).toHaveLength(1)
  })

  it('refuses a key that was used for something else', async () => {
    await act(signOut)
    const other = await act({ ...signOut, accountId: 'usr_2' })
    expect(other.status).toBe(409)
    expect(error(other.body).code).toBe('conflict')
    expect(app.effects).toHaveLength(1)
  })

  it('does not run without the owner, a code, or an unused code', async () => {
    expect((await act(signOut, { headers: { origin: ORIGIN } as never })).status).toBe(401)
    for (const code of ['', await wrongCode()]) {
      expect((await act(signOut, { code })).status).toBeGreaterThanOrEqual(400)
    }
    expect(app.effects).toEqual([])
    expect(await rows()).toEqual([])

    const code = await totp(uri)
    expect((await act(signOut, { code })).status).toBe(200)
    const used = await act(signOut, { code, key: 'key-00000002' })
    expect(used.status).toBe(403)
    expect(error(used.body).code).toBe('totp_required')
    expect(app.effects).toHaveLength(1)
  })

  it.each([
    [freeze, NAME],
    [{ action: 'organization.delete', organizationId: 'org_1' }, NAME],
    [{ action: 'account.disable', accountId: 'usr_1' }, 'Rina Lestari'],
    [{ action: 'account.delete', accountId: 'usr_1' }, 'Rina Lestari'],
  ])('needs the real name for $action, and a typo keeps the code', async (action, name) => {
    const code = await totp(uri)
    for (const typed of [undefined, '', 'Toko', name.toLowerCase(), 'Laundry Kilat']) {
      const refused = await act(action, { code, name: typed })
      expect(refused.status, String(typed)).toBe(400)
      expect(error(refused.body).field).toBe('confirmName')
    }
    expect(app.effects).toEqual([])
    expect(await rows()).toEqual([])
    expect((await act(action, { code, name })).status).toBe(200)
  })

  it('refuses a target the app does not have, by name', async () => {
    const refused = await act({ ...freeze, organizationId: 'org_9' }, { name: NAME })
    expect(refused.status).toBe(400)
    expect(app.effects).toEqual([])
  })

  it('does nothing when the name cannot be read', async () => {
    app.mode = 'down'
    expect((await act(freeze, { name: NAME })).status).toBe(503)
    expect(app.sent()).toEqual([])
    expect(await rows()).toEqual([])
    expect(await codesUsed()).toBe(0)
  })

  it.each<Mode>(['hang', 'dieAfterEffect', 'garbage'])(
    'is unknown when the app answers with %s, and safe to repeat',
    async (mode) => {
      app.mode = mode
      const lost = await act(freeze, { name: NAME })
      expect(lost.status).toBe(503)
      expect(error(lost.body).code).toBe('app_unavailable')
      expect(await rows()).toMatchObject([{ result: 'pending' }])

      app.mode = 'ok'
      const again = await act(freeze, { name: NAME, code: '000000' })
      expect(again.status).toBe(200)
      expect(app.effects).toHaveLength(1)
      expect(await rows()).toMatchObject([{ result: 'ok' }])
    },
  )

  it('asks for a new code to repeat an old unanswered action, not for the name', async () => {
    app.mode = 'dieAfterEffect'
    await act(freeze, { name: NAME })
    app.mode = 'ok'
    LIMITS.resendMs = 0
    const without = await act(freeze, { code: await wrongCode() })
    expect(without.status).toBe(403)
    expect(await rows()).toMatchObject([{ result: 'pending' }])
    await forgetCodes()
    expect((await act(freeze)).status).toBe(200)
    expect(app.effects).toHaveLength(1)
  })

  it.each<Mode>(['limited', 'down'])(
    'stays unknown when a repeat meets %s before the app looks at the key',
    async (mode) => {
      app.mode = 'dieAfterEffect'
      await act(signOut)
      app.mode = mode
      const again = await act(signOut)
      expect(again.status).toBe(503)
      expect(error(again.body).code).toBe('app_unavailable')
      expect(await rows()).toMatchObject([{ result: 'pending' }])
      app.mode = 'ok'
      expect((await act(signOut)).status).toBe(200)
      expect(app.effects).toHaveLength(1)
    },
  )

  it('keeps a refusal and gives it again, without the words of the app', async () => {
    app.mode = 'missing'
    const first = await act(signOut)
    expect(first.status).toBe(404)
    expect(error(first.body).code).toBe('not_found')
    app.mode = 'ok'
    expect(await act(signOut)).toEqual(first)
    expect(app.sent()).toHaveLength(1)
    const audit = await rows()
    expect(audit).toMatchObject([{ result: 'failed' }])
    expect(JSON.stringify([audit, first.body])).not.toContain('Rina')
  })

  it('keeps the title of an announcement and nothing else of it', async () => {
    const send = {
      action: 'announcement.send',
      title: 'Server dirawat',
      body: 'Minggu dini hari ya.',
      audience: 'all',
    }
    const sent = await act(send)
    expect(sent.body).toEqual({ ok: true, recipients: 59 })
    expect(await act(send)).toEqual(sent)
    const audit = await rows()
    expect(audit).toMatchObject([{ detail: { title: 'Server dirawat', recipients: 59 } }])
    expect(JSON.stringify(audit)).not.toContain('dini hari')
  })

  it('sends an announcement to one business only, and never the same key to another', async () => {
    const send = {
      action: 'announcement.send',
      title: 'Libur',
      body: 'Besok.',
      audience: 'all',
      organizationId: 'org_1',
    }
    expect((await act(send)).status).toBe(200)
    expect(app.effects).toEqual([send])
    expect(await rows()).toMatchObject([{ target: 'org_1', result: 'ok' }])
    const { organizationId: _one, ...everybody } = send
    for (const other of [everybody, { ...send, organizationId: 'org_2' }]) {
      expect((await act(other)).status).toBe(409)
    }
    expect(app.effects).toHaveLength(1)
  })

  it('shows in the history without ids, unanswered ones as pending', async () => {
    const history = async (query = '') => {
      const url = `${ORIGIN}/api/v1/history${query}`
      return HistoryPage.parse(await (await api.request(url, { headers: bearer }, env)).json())
    }
    app.mode = 'hang'
    const pending = act(signOut)
    await vi.waitFor(() => expect(app.sent()).toHaveLength(1))
    await pending
    expect((await history()).items).toMatchObject([{ result: 'pending', target: null }])

    app.mode = 'ok'
    await forgetCodes()
    const send = { action: 'announcement.send', title: 'Libur', body: 'Besok.', audience: 'all' }
    await act(send, { key: 'key-00000002' })
    const sent = await history('?action=announcement.send')
    expect(sent.total).toBe(1)
    expect(sent.items).toMatchObject([
      { result: 'ok', announcement: { title: 'Libur', recipients: 59 } },
    ])
  })

  it('leaves a request that is still being checked out of the history', async () => {
    await db()
      .insert(schema.auditLog)
      .values({
        ...{ id: 'a', at: new Date(0), actor: 'owner', action: freeze.action, result: 'pending' },
        detail: { phase: 'checking' },
      })
    const response = await api.request(`${ORIGIN}/api/v1/history`, { headers: bearer }, env)
    expect(HistoryPage.parse(await response.json()).total).toBe(0)
  })

  it('checks the request before anything happens', async () => {
    const short = await act(signOut, { key: 'x' })
    expect(error(short.body).field).toBe('Idempotency-Key')
    for (const [action, slug] of [
      [{ action: 'account.promote', accountId: 'usr_1' }, 'catatkerja'],
      [freeze, 'catatsaldo'],
    ] as const) {
      const bindings = { CATATSALDO_OPS_SECRET: 's' }
      const refused = await act(action, { slug, bindings })
      expect(refused.status).toBe(422)
      expect(error(refused.body).field).toBe('action')
    }
    expect((await act({ action: 'account.signOut' })).status).toBe(400)
    const off = await act(signOut, { bindings: { CATATKERJA_OPS_SECRET: undefined } })
    expect(off.status).toBe(503)
    expect(app.requests).toEqual([])
    expect(await rows()).toEqual([])
  })
})
