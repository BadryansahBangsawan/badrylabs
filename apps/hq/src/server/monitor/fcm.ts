/**
 * One data message to one phone through Firebase Cloud Messaging HTTP v1, signed in as a service
 * account with Web Crypto. An error never carries the secret, a token or a phone's address.
 *
 * https://firebase.google.com/docs/cloud-messaging/send/v1-api
 * https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages
 * https://firebase.google.com/docs/cloud-messaging/error-codes
 * https://developers.google.com/identity/protocols/oauth2/service-account
 */
import { z } from 'zod'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging'
const TIMEOUT_MS = 5000
/** A token is left this long before it ends. */
const EARLY_MS = 5 * 60_000

const Account = z.object({
  project_id: z.string().regex(/^[a-z0-9-]+$/),
  private_key_id: z.string().min(1),
  client_email: z.string().min(1),
  private_key: z.string().min(1),
})
type Account = z.infer<typeof Account>

const Token = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() })

const Refusal = z.object({
  error: z.object({
    message: z.string().optional(),
    details: z
      .array(
        z.object({
          errorCode: z.string().optional(),
          fieldViolations: z.array(z.object({ field: z.string().optional() })).optional(),
        }),
      )
      .optional(),
  }),
})

/** `dead`: Google will never take this address again. */
export type Sent = 'sent' | 'dead'

/** Per isolate, which is enough for the few messages there are. */
let cached: { key: string; token: string; until: number } | undefined

export const forgetAccessToken = () => {
  cached = undefined
}

function readAccount(secret: string): Account {
  try {
    return Account.parse(JSON.parse(secret))
  } catch {
    // The parser's own message can quote the secret.
    throw new Error('fcm service account is not usable')
  }
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')

const part = (value: object) => base64Url(new TextEncoder().encode(JSON.stringify(value)))

async function assertion(account: Account, now: number) {
  const iat = Math.floor(now / 1000)
  const header = { alg: 'RS256', typ: 'JWT', kid: account.private_key_id }
  const claims = { iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }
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

async function accessToken(account: Account, post: typeof fetch, now: number) {
  const key = `${account.client_email}/${account.private_key_id}`
  if (cached?.key === key && now < cached.until) return cached.token
  const signed = await assertion(account, now).catch(() => {
    throw new Error('fcm service account is not usable')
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
  cached = { key, token, until: now + expires_in * 1000 - EARLY_MS }
  return token
}

/**
 * Only what names the address itself. A 400 can also mean that our message is wrong, and that
 * must not empty the list.
 */
function isDead(status: number, body: unknown) {
  const error = Refusal.safeParse(body).data?.error
  if (!error) return false
  const details = error.details ?? []
  if (details.some((detail) => detail.errorCode === 'UNREGISTERED')) return true
  if (status !== 400) return false
  return (
    /registration token/i.test(error.message ?? '') ||
    details.some((detail) =>
      detail.fieldViolations?.some((violation) => violation.field === 'message.token'),
    )
  )
}

export const fcmSender =
  (secret: string, post: typeof fetch = fetch, clock: () => number = Date.now) =>
  async (address: string, data: Record<string, string>, urgent: boolean): Promise<Sent> => {
    const account = readAccount(secret)
    const token = await accessToken(account, post, clock())
    const response = await post(
      `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        // `token` is what the app registers today; Google now prefers `fid`, see the docs above.
        body: JSON.stringify({
          message: { token: address, data, android: { priority: urgent ? 'HIGH' : 'NORMAL' } },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    )
    if (response.ok) return 'sent'
    if (response.status === 401) forgetAccessToken()
    if (isDead(response.status, await response.json().catch(() => null))) return 'dead'
    throw new Error(`fcm http ${response.status}`)
  }
