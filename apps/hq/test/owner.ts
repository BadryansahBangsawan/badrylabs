/** The owner of the tests, signing in the way a browser or the Android app does. */
import { env } from 'cloudflare:workers'
import { api } from '../src/server/api'
import { ownerStatements } from '../src/server/auth/owner'
import { totp } from './totp'

export { totp }

export const ORIGIN = 'https://hq.test'
export const OWNER = {
  email: 'owner@contoh.id',
  name: 'Pemilik',
  password: 'kata-sandi-khusus-test',
}

export async function createOwner(input = OWNER) {
  const owner = await ownerStatements(input, env.BETTER_AUTH_SECRET)
  await env.DB.batch(owner.statements.map(({ sql, params }) => env.DB.prepare(sql).bind(...params)))
  return owner
}

let address = 0
/** Every client has its own address, so one test's attempts do not limit the next. */
export const nextAddress = () => `203.0.113.${++address}`

/** A client that keeps cookies, like a browser. */
export function client(ip = nextAddress()) {
  const jar = new Map<string, string>()
  const request = async (
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) => {
    const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
    const response = await api.request(
      `${ORIGIN}${path}`,
      {
        method,
        headers: {
          'cf-connecting-ip': ip,
          origin: ORIGIN,
          ...(cookie && { cookie }),
          ...(body !== undefined && { 'content-type': 'application/json' }),
          ...headers,
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      },
      env,
    )
    for (const line of response.headers.getSetCookie()) {
      const [pair = ''] = line.split(';')
      const name = pair.slice(0, pair.indexOf('='))
      if (/max-age=0(;|$)/i.test(line)) jar.delete(name)
      else jar.set(name, pair.slice(pair.indexOf('=') + 1))
    }
    return response
  }
  return {
    jar,
    request,
    password: (password = OWNER.password, email = OWNER.email) =>
      request('POST', '/api/auth/sign-in/email', { email, password }),
    code: (code: string) => request('POST', '/api/auth/two-factor/verify-totp', { code }),
    recover: (code: string) => request('POST', '/api/auth/two-factor/verify-backup-code', { code }),
  }
}

export async function signedIn(uri: string) {
  const browser = client()
  await browser.password()
  const response = await browser.code(await totp(uri))
  const token = response.headers.get('set-auth-token') ?? ''
  return { ...browser, token, bearer: { authorization: `Bearer ${token}` } }
}

/** Creates the owner, signs in and calls the API as the phone does, with a bearer token. */
export async function ownerApi() {
  const { bearer } = await signedIn((await createOwner()).totpUri)
  return (path: string, init: RequestInit = {}, bindings: Env = env) =>
    api.request(`${ORIGIN}${path}`, { ...init, headers: { ...init.headers, ...bearer } }, bindings)
}
