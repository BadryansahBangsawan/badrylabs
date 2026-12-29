import { applyD1Migrations, createExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { api } from '../src/server/api'
import { redact, withRequestLog } from '../src/server/log'
import { SiteEntrypoint } from '../src/server/site-entrypoint'
import { createOwner, ORIGIN, OWNER, totp } from './owner'

let owner: Awaited<ReturnType<typeof createOwner>>
const lines: string[] = []
for (const level of ['log', 'warn', 'error'] as const) {
  vi.spyOn(console, level).mockImplementation((...args) => {
    lines.push(args.map(String).join(' '))
  })
}

const hq = withRequestLog((request) => api.fetch(request, env))
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  hq(
    new Request(`${ORIGIN}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cf-connecting-ip': '198.51.100.7',
        origin: ORIGIN,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  )

const parsed = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>)

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
  owner = await createOwner()
})
afterEach(() => {
  lines.length = 0
})

describe('request logs', () => {
  it('give every request one JSON line under an id the answer carries', async () => {
    const response = await hq(
      new Request(`${ORIGIN}/api/v1/sessions?q=sari@example.com`, {
        headers: { 'x-request-id': 'chosen-by-the-client' },
      }),
    )
    const id = response.headers.get('x-request-id')
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(parsed()).toEqual([
      expect.objectContaining({
        level: 'info',
        message: 'request',
        requestId: id,
        method: 'GET',
        path: '/api/v1/sessions',
        status: 401,
      }),
    ])
  })

  it('hold no password, code, token, cookie or address of a sign-in', async () => {
    await post('/api/auth/sign-in/email', { email: 'siapa@contoh.id', password: OWNER.password })
    await post('/api/auth/sign-in/email', { email: OWNER.email, password: 'salah-salah-salah' })
    const first = await post('/api/auth/sign-in/email', {
      email: OWNER.email,
      password: OWNER.password,
    })
    const cookie = first.headers
      .getSetCookie()
      .map((line) => line.split(';')[0])
      .join('; ')
    const code = await totp(owner.totpUri)
    const second = await post('/api/auth/two-factor/verify-totp', { code }, { cookie })
    const token = second.headers.get('set-auth-token') as string
    expect(token).toBeTruthy()

    const all = lines.join('\n')
    const secrets = [
      OWNER.password,
      'salah-salah-salah',
      OWNER.email,
      'siapa@contoh.id',
      token,
      token.split('.')[0] as string,
      `"${code}"`,
      env.BETTER_AUTH_SECRET,
      new URL(owner.totpUri).searchParams.get('secret') as string,
      // A cleared cookie has no value.
      ...cookie.split('; ').flatMap((pair) => pair.split('=')[1] || []),
    ]
    for (const secret of secrets) expect(all).not.toContain(secret)
    expect(parsed().filter((line) => line.message === 'request')).toHaveLength(4)
  })

  it('keep the values of a failed query out, with the id of the request', async () => {
    const story = {
      text: 'Cerita rahasia toko saya.',
      name: 'Sari Rahasia',
      contact: 'sari@example.com',
      locale: 'id',
      turnstileToken: 'token-rahasia',
    }
    const broken = {
      ...env,
      DB: {
        prepare: () => {
          throw new Error(`Failed query, params: ${Object.values(story).join(',')}`)
        },
      } as unknown as D1Database,
    }
    const site = new SiteEntrypoint(createExecutionContext(), broken)
    const response = await withRequestLog((request) => Promise.resolve(site.fetch(request)))(
      new Request(`${ORIGIN}/api/public/stories`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': 'key-00000001' },
        body: JSON.stringify(story),
      }),
    )
    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ error: { code: 'internal' } })
    const id = response.headers.get('x-request-id')
    expect(parsed()).toContainEqual(expect.objectContaining({ level: 'error', requestId: id }))
    for (const value of Object.values(story).filter((value) => value !== 'id')) {
      expect(lines.join('\n')).not.toContain(value)
    }
  })

  it('keep them out when the database fails during a sign-in', async () => {
    // The words "no such table" make the sign-in library print the whole message.
    const broken = {
      ...env,
      DB: {
        prepare: (query: string) => {
          // Only the look-up of the account fails, inside the library's own error handling.
          if (/from "user"/.test(query)) throw new Error('no such table, params: kata-rahasia')
          return env.DB.prepare(query)
        },
        batch: env.DB.batch.bind(env.DB),
      } as unknown as D1Database,
    }
    const response = await withRequestLog((request) => Promise.resolve(api.fetch(request, broken)))(
      new Request(`${ORIGIN}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ email: OWNER.email, password: 'kata-rahasia' }),
      }),
    )
    expect(response.status).toBe(500)
    const id = response.headers.get('x-request-id')
    expect(parsed()).toContainEqual(expect.objectContaining({ level: 'error', requestId: id }))
    expect(lines.join('\n')).not.toContain('kata-rahasia')
  })

  it('answer and log an error that nothing caught', async () => {
    const response = await withRequestLog(() => {
      throw new Error('contact 0812 3456 7890 sari@example.com')
    })(new Request(`${ORIGIN}/sari@example.com`))
    expect(response.status).toBe(500)
    expect(lines.join('\n')).not.toMatch(/sari|3456/)
  })

  it('redact addresses, phone numbers and tokens', () => {
    const text = redact('sari@example.com, +62 852-4430-4050, abcdefghijklmnopqrstuvwxyz012345')
    expect(text).toBe('[redacted], [redacted], [redacted]')
    expect(redact('Invalid password')).toBe('Invalid password')
  })
})
