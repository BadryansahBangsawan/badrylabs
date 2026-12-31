/** Every action of the contract through hq against the two real servers, and what it did there. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ApiError, OpsAction, OpsActionResult } from '../../packages/contract/src/index'
import type { AppSlug } from './stack'
import {
  app,
  count,
  json,
  type Login,
  makeSaldoUser,
  makeUsaha,
  signIn,
  signUp,
  startWorld,
  type World,
} from './world'

let world: World
let alfa: Awaited<ReturnType<typeof makeUsaha>>
let beta: Awaited<ReturnType<typeof makeUsaha>>
let orphan: Login
const saldo: Awaited<ReturnType<typeof makeSaldoUser>>[] = []

beforeAll(async () => {
  world = await startWorld()
  alfa = await makeUsaha('Alfa')
  beta = await makeUsaha('Beta')
  orphan = await signUp('Yatim Piatu', 'yatim@e2e.test')
  for (let i = 1; i <= 4; i++) {
    saldo.push(
      await makeSaldoUser(world.db.catatsaldo, world.secrets, `saldo-${i}`, `Warga Saldo ${i}`),
    )
  }
  await world.signInOwner()
})
afterAll(() => world?.stop())

type Action = OpsAction
const newKey = () => crypto.randomUUID()
const performed = new Set<string>()

interface Sent {
  key?: string
  name?: string
  code?: string
}

async function act(slug: AppSlug, action: object, sent: Sent = {}) {
  const totp = sent.code ?? (await world.code())
  return world.hq(`/api/v1/apps/${slug}/actions`, {
    method: 'POST',
    headers: { 'idempotency-key': sent.key ?? newKey() },
    body: JSON.stringify({ action, totp, confirmName: sent.name }),
  })
}

/** The app itself, with its secret, past hq. */
const direct = (slug: AppSlug, action: object, key: string) =>
  app(slug, '/api/ops/v1/actions', {
    method: 'POST',
    token: world.secrets[slug],
    headers: { 'idempotency-key': key },
    body: JSON.stringify(action),
  })

async function done(response: Response, recipients: number | null = null) {
  const body = await json(response)
  expect(response.status, JSON.stringify(body)).toBe(200)
  expect(OpsActionResult.parse(body)).toEqual(body)
  expect(body).toEqual({ ok: true, recipients })
}

async function refused(response: Response, status: number, code: string, field?: string) {
  const body = await json(response)
  expect(response.status, JSON.stringify(body)).toBe(status)
  expect(ApiError.parse(body).error).toMatchObject({ code, ...(field && { field }) })
}

const auditRows = async (key: string) =>
  (
    await world.db.hq
      .prepare('SELECT action, app, result FROM audit_log WHERE idempotency_key = ?')
      .bind(key)
      .all()
  ).results

/** The rows an app keeps about one key: one, however often it was asked. */
const keyRows = (slug: AppSlug, key: string) =>
  count(
    world.db[slug],
    `SELECT count(*) AS n FROM ${slug === 'catatkerja' ? 'ops_actions' : 'ops_idempotency'} WHERE key = ?`,
    key,
  )

/**
 * One action, as the contract promises it: twice at once and once more later give one effect, one
 * call, one code and one audit row; the app answers the same key the same; another body is 409.
 */
async function once(
  slug: AppSlug,
  action: Action,
  { name, recipients = null }: { name?: string; recipients?: number | null } = {},
) {
  performed.add(action.action)
  const key = newKey()
  const before = world.relays[slug].actions()
  const sent = { key, name, code: await world.code() }
  const twins = await Promise.all([act(slug, action, sent), act(slug, action, sent)])
  for (const response of twins) await done(response, recipients)
  await done(await act(slug, action, sent), recipients)
  expect(world.relays[slug].actions() - before).toBe(1)
  expect(await auditRows(key)).toEqual([{ action: action.action, app: slug, result: 'ok' }])

  await done(await direct(slug, action, key), recipients)
  expect(await keyRows(slug, key)).toBe(1)

  const other =
    'accountId' in action
      ? { ...action, accountId: `${action.accountId}x` }
      : 'organizationId' in action
        ? { ...action, organizationId: `${action.organizationId}x` }
        : { ...action, title: `${action.title} lain` }
  await refused(await act(slug, other, { ...sent, key }), 409, 'conflict')
  await refused(await direct(slug, other, key), 409, 'conflict')
}

const history = async () => {
  const response = await world.hq('/api/v1/history')
  expect(response.status).toBe(200)
  return (await json<{ items: { action: string; result: string }[] }>(response)).items
}

describe('CatatKerja', () => {
  const slug = 'catatkerja'
  const db = () => world.db.catatkerja
  const profile = (token: string) => app(slug, '/api/me', { token })
  const usaha = (token: string) => app(slug, '/api/organizations/current', { token })
  const inbox = (title: string) =>
    count(db(), 'SELECT count(*) AS n FROM notifications WHERE title = ?', title)

  it('refuses to delete a business that is not frozen', async () => {
    const action = { action: 'organization.delete', organizationId: beta.id } as const
    await refused(await act(slug, action, { name: beta.name }), 409, 'conflict')
    expect(await count(db(), 'SELECT count(*) AS n FROM organizations')).toBe(2)
  })

  it('refuses a destructive action with the wrong name, and a code used before', async () => {
    const action = { action: 'organization.freeze', organizationId: alfa.id } as const
    await refused(await act(slug, action, { name: 'Usaha Lain' }), 400, 'invalid_request')
    expect((await usaha(alfa.owner.token)).status).toBe(200)

    const code = await world.code()
    const activate = { action: 'organization.activate', organizationId: alfa.id } as const
    await done(await act(slug, activate, { code }))
    await refused(await act(slug, activate, { code }), 403, 'totp_required')
  })

  it('freezes and activates a business', async () => {
    const target = { organizationId: alfa.id }
    await once(slug, { action: 'organization.freeze', ...target }, { name: alfa.name })
    expect((await usaha(alfa.owner.token)).status).toBe(403)
    expect((await usaha(alfa.staff.token)).status).toBe(403)
    await once(slug, { action: 'organization.activate', ...target })
    expect((await usaha(alfa.owner.token)).status).toBe(200)
  })

  it('raises the limits of one business only', async () => {
    const limits = { employeeLimit: 40, branchLimit: 3 }
    await once(slug, { action: 'organization.setLimits', organizationId: alfa.id, ...limits })
    const { results } = await db()
      .prepare(
        'SELECT id, employee_limit AS employeeLimit, branch_limit AS branchLimit FROM organizations WHERE employee_limit = 40 OR branch_limit = 3',
      )
      .all()
    expect(results).toEqual([{ id: alfa.id, ...limits }])
  })

  it('signs an account out', async () => {
    expect((await profile(alfa.staff.token)).status).toBe(200)
    await once(slug, { action: 'account.signOut', accountId: alfa.staff.id })
    expect((await profile(alfa.staff.token)).status).toBe(401)
  })

  it('sends one password reset', async () => {
    const tokens = () =>
      count(db(), 'SELECT count(*) AS n FROM verification WHERE value = ?', alfa.owner.id)
    const before = await tokens()
    await once(slug, { action: 'account.sendPasswordReset', accountId: alfa.owner.id })
    expect((await tokens()) - before).toBe(1)
  })

  it('disables and enables a sign-in', async () => {
    const target = { accountId: alfa.staff.id }
    await once(slug, { action: 'account.disable', ...target }, { name: alfa.staff.name })
    expect((await signIn(alfa.staff.email)).status).toBe(403)
    await once(slug, { action: 'account.enable', ...target })
    expect((await signIn(alfa.staff.email)).status).toBe(200)
  })

  it('writes an announcement once to every inbox', async () => {
    const action = {
      action: 'announcement.send',
      title: 'Jadwal baru',
      body: 'Mulai besok.',
      audience: 'all',
    } as const
    const audience = await json<{ recipients: number }>(
      await world.hq(`/api/v1/apps/${slug}/audience?audience=all`),
    )
    expect(audience.recipients).toBe(4)
    await once(slug, action, { recipients: 4 })
    expect(await inbox('Jadwal baru')).toBe(4)
  })

  it('writes an announcement for one business to nobody else', async () => {
    const audience = await json<{ recipients: number }>(
      await world.hq(`/api/v1/apps/${slug}/audience?audience=all&organizationId=${alfa.id}`),
    )
    expect(audience.recipients).toBe(2)
    const action = {
      action: 'announcement.send',
      title: 'Khusus Alfa',
      body: 'Cuma kalian.',
      audience: 'all',
      organizationId: alfa.id,
    } as const
    await once(slug, action, { recipients: 2 })
    const { results } = await db()
      .prepare('SELECT DISTINCT organization_id AS id FROM notifications WHERE title = ?')
      .bind('Khusus Alfa')
      .all<{ id: string }>()
    expect(results).toEqual([{ id: alfa.id }])
  })

  it('writes one announcement when the app is asked twice at once with one key', async () => {
    const action = {
      action: 'announcement.send',
      title: 'Serentak',
      body: 'Sekali saja.',
      audience: 'owner',
    } as const
    const key = newKey()
    const twins = await Promise.all([direct(slug, action, key), direct(slug, action, key)])
    for (const response of twins) await done(response, 2)
    expect(await inbox('Serentak')).toBe(2)
  })

  it('deletes a login without a business', async () => {
    const action = { action: 'account.delete', accountId: orphan.id } as const
    await once(slug, action, { name: orphan.name })
    expect(await count(db(), 'SELECT count(*) AS n FROM "user" WHERE id = ?', orphan.id)).toBe(0)
  })

  it('deletes a frozen business and leaves the other one alone', async () => {
    const target = { organizationId: beta.id }
    await once(slug, { action: 'organization.freeze', ...target }, { name: beta.name })
    await once(slug, { action: 'organization.delete', ...target }, { name: beta.name })
    const left = await db().prepare('SELECT id FROM organizations').all<{ id: string }>()
    expect(left.results).toEqual([{ id: alfa.id }])
  })

  it.each([
    { action: 'organization.activate', organizationId: 'tidak-ada' },
    { action: 'account.signOut', accountId: 'tidak-ada' },
    { action: 'account.enable', accountId: 'tidak-ada' },
    { action: 'account.sendPasswordReset', accountId: 'tidak-ada' },
  ])('answers 404 for $action on a row that is not there', async (action) => {
    const key = newKey()
    await refused(await act(slug, action, { key }), 404, 'not_found')
    expect(await auditRows(key)).toEqual([{ action: action.action, app: slug, result: 'failed' }])
    await refused(await act(slug, action, { key }), 404, 'not_found')
  })
})

describe('CatatSaldo', () => {
  const slug = 'catatsaldo'
  const db = () => world.db.catatsaldo
  const backup = (token: string) => app(slug, '/api/backup', { token })
  const user = (index: number) => saldo[index] as (typeof saldo)[number]
  const rows = (table: string, column: string, id: string) =>
    count(db(), `SELECT count(*) AS n FROM ${table} WHERE ${column} = ?`, id)

  it('signs an account out', async () => {
    expect((await backup(user(0).token)).status).not.toBe(401)
    await once(slug, { action: 'account.signOut', accountId: user(0).id })
    expect((await backup(user(0).token)).status).toBe(401)
  })

  it('disables and enables an account, keeping its data', async () => {
    const target = { accountId: user(1).id }
    await once(slug, { action: 'account.disable', ...target }, { name: user(1).name })
    expect(await rows('user_disabled', 'user_id', user(1).id)).toBe(1)
    expect((await backup(user(1).token)).status).toBe(401)
    await once(slug, { action: 'account.enable', ...target })
    expect(await rows('user_disabled', 'user_id', user(1).id)).toBe(0)
    expect(await rows('"user"', 'id', user(1).id)).toBe(1)
  })

  it('deletes an account', async () => {
    const action = { action: 'account.delete', accountId: user(2).id } as const
    await once(slug, action, { name: user(2).name })
    expect(await rows('"user"', 'id', user(2).id)).toBe(0)
    expect(await rows('"user"', 'id', user(3).id)).toBe(1)
  })

  it.each(['account.signOut', 'account.enable'])('answers 404 for %s on nobody', async (action) => {
    const key = newKey()
    await refused(await act(slug, { action, accountId: 'tidak-ada' }, { key }), 404, 'not_found')
    expect(await auditRows(key)).toEqual([{ action, app: slug, result: 'failed' }])
  })

  it.each([
    { action: 'account.sendPasswordReset', accountId: 'saldo-4' },
    { action: 'announcement.send', title: 'Halo', body: 'Halo.', audience: 'all' },
  ])('answers 422 for $action, which the app does not have', async (action) => {
    performed.add(action.action)
    const key = newKey()
    await refused(await act(slug, action, { key }), 422, 'invalid_request', 'action')
    expect(await auditRows(key)).toEqual([{ action: action.action, app: slug, result: 'failed' }])
  })
})

describe('a destructive action on a row that is not there', () => {
  it.each([
    ['catatkerja', { action: 'organization.freeze', organizationId: 'tidak-ada' }],
    ['catatkerja', { action: 'organization.delete', organizationId: 'tidak-ada' }],
    ['catatkerja', { action: 'account.disable', accountId: 'tidak-ada' }],
    ['catatkerja', { action: 'account.delete', accountId: 'tidak-ada' }],
    ['catatsaldo', { action: 'account.disable', accountId: 'tidak-ada' }],
    ['catatsaldo', { action: 'account.delete', accountId: 'tidak-ada' }],
  ] as const)('stops at the name in hq and is 404 at %s', async (slug, action) => {
    const before = world.relays[slug].actions()
    const answer = await act(slug, action, { name: 'Siapa Saja' })
    await refused(answer, 400, 'invalid_request', 'confirmName')
    expect(world.relays[slug].actions()).toBe(before)
    await refused(await direct(slug, action, newKey()), 404, 'not_found')
  })
})

describe('what an app does not know', () => {
  it.each([
    ['catatkerja', { action: 'account.promote', accountId: 'x' }],
    ['catatsaldo', { action: 'organization.freeze', organizationId: 'x' }],
  ] as const)('is 422 at hq for %s, which is not asked', async (slug, action) => {
    const before = world.relays[slug].actions()
    await refused(await act(slug, action), 422, 'invalid_request', 'action')
    expect(world.relays[slug].actions()).toBe(before)
  })

  it.each(['catatkerja', 'catatsaldo'] as const)('is 422 at %s itself', async (slug) => {
    const response = await direct(slug, { action: 'account.promote', accountId: 'x' }, newKey())
    await refused(response, 422, 'invalid_request', 'action')
  })
})

describe('a server that stops in the middle of an action', () => {
  /** The app does it, the answer is lost and the server is gone; later it is back. */
  async function cutAndSettle(
    slug: AppSlug,
    action: Action,
    name: string | undefined,
    recipients: number | null,
  ) {
    const key = newKey()
    const relay = world.relays[slug]
    const before = relay.actions()
    const sent = { key, name, code: await world.code() }
    const cut = relay.cutNextAnswer()
    const pending = act(slug, action, sent)
    await cut
    await world.stopApp(slug)

    const lost = await json<{ error: { code: string; message: string } }>(await pending)
    expect(lost.error).toMatchObject({ code: 'app_unavailable' })
    expect(lost.error.message).toContain('belum diketahui')
    expect(await auditRows(key)).toEqual([{ action: action.action, app: slug, result: 'pending' }])
    expect((await history()).find((item) => item.action === action.action)?.result).toBe('pending')
    await refused(await act(slug, action, sent), 503, 'app_unavailable')

    await world.restartApp(slug)
    await done(await act(slug, action, sent), recipients)
    await done(await act(slug, action, sent), recipients)
    expect(await auditRows(key)).toEqual([{ action: action.action, app: slug, result: 'ok' }])
    expect(await keyRows(slug, key)).toBe(1)
    expect(relay.actions() - before).toBeGreaterThanOrEqual(2)
  }

  it('CatatKerja: an announcement reaches each inbox once', async () => {
    const action = {
      action: 'announcement.send',
      title: 'Terputus',
      body: 'Tetap sekali.',
      audience: 'all',
    } as const
    await cutAndSettle('catatkerja', action, undefined, 2)
    const sql = 'SELECT count(*) AS n FROM notifications WHERE title = ?'
    expect(await count(world.db.catatkerja, sql, 'Terputus')).toBe(2)
  })

  it('CatatSaldo: a deletion is settled though the name is gone', async () => {
    const target = saldo[3] as (typeof saldo)[number]
    const action = { action: 'account.delete', accountId: target.id } as const
    await cutAndSettle('catatsaldo', action, target.name, null)
    const sql = 'SELECT count(*) AS n FROM "user" WHERE id = ?'
    expect(await count(world.db.catatsaldo, sql, target.id)).toBe(0)
  })
})

it('has run every action of the contract', () => {
  const all = OpsAction.options.map((option) => option.shape.action.value)
  expect([...performed].sort()).toEqual([...all].sort())
})
