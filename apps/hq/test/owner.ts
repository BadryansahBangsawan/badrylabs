/** The owner of the tests, signing in the way a browser or the Android app does. */
import { env } from 'cloudflare:workers'
import { api } from '../src/server/api'
import { ownerStatements } from '../src/server/auth/owner'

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

/** RFC 6238 as an authenticator app computes it from the `otpauth:` address. */
export async function totp(uri: string, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const secret = new URL(uri).searchParams.get('secret') ?? ''
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('')
  const bytes = new Uint8Array((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)))
  const key = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-1' }, false, [
    'sign',
  ])
  const counter = new DataView(new ArrayBuffer(8))
  counter.setBigUint64(0, BigInt(Math.floor(at / 30_000)))
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, counter.buffer))
  const offset = mac.getUint8(19) & 15
  return String((mac.getUint32(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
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
