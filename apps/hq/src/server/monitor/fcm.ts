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
import { accessToken, forgetAccessTokens, readServiceAccount } from '../google'

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging'
const TIMEOUT_MS = 5000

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

export const forgetAccessToken = forgetAccessTokens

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
    const account = readServiceAccount(secret, 'fcm', {
      project_id: z.string().regex(/^[a-z0-9-]+$/),
    })
    const token = await accessToken(account, SCOPE, 'fcm', post, clock())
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
