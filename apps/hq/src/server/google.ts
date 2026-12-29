/**
 * Signing in to Google as a service account with Web Crypto. A token is kept per account and scope
 * until shortly before it ends. An error never carries the secret or a token.
 *
 * https://developers.google.com/identity/protocols/oauth2/service-account
 */
import { z } from 'zod'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const TIMEOUT_MS = 5000
/** A token is left this long before it ends. */
const EARLY_MS = 5 * 60_000

const Account = z.object({
  private_key_id: z.string().min(1),
  client_email: z.string().min(1),
  private_key: z.string().min(1),
})
export type ServiceAccount = z.infer<typeof Account>

const Token = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() })

/** Per isolate, which is enough for the few calls there are. */
const cache = new Map<string, { token: string; until: number }>()

export const forgetAccessTokens = () => cache.clear()

/** `shape` adds what a caller needs beyond signing; `use` names the caller in the error. */
export function readServiceAccount<T extends z.ZodRawShape>(secret: string, use: string, shape: T) {
  try {
    return Account.extend(shape).parse(JSON.parse(secret))
  } catch {
    // The parser's own message can quote the secret.
    throw new Error(`${use} service account is not usable`)
  }
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')

const part = (value: object) => base64Url(new TextEncoder().encode(JSON.stringify(value)))

async function assertion(account: ServiceAccount, scope: string, now: number) {
  const iat = Math.floor(now / 1000)
  const header = { alg: 'RS256', typ: 'JWT', kid: account.private_key_id }
  const claims = { iss: account.client_email, scope, aud: TOKEN_URL, iat, exp: iat + 3600 }
  const unsigned = `${part(header)}.${part(claims)}`
  const der = atob(account.private_key.replace(/-----[^-]+-----|\s/g, ''))
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(der, (c) => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  )
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`
}

export async function accessToken(
  account: ServiceAccount,
  scope: string,
  use: string,
  post: typeof fetch,
  now: number,
) {
  const key = `${account.client_email}/${account.private_key_id}/${scope}`
  const cached = cache.get(key)
  if (cached && now < cached.until) return cached.token
  const signed = await assertion(account, scope, now).catch(() => {
    throw new Error(`${use} service account is not usable`)
  })
  const response = await post(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: signed,
    }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`google token http ${response.status}`)
  const { access_token: token, expires_in } = Token.parse(await response.json())
  cache.set(key, { token, until: now + expires_in * 1000 - EARLY_MS })
  return token
}
