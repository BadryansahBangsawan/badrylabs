import { type ApiFailure, readAnswer } from '../data/answer'

/** The served sign-in calls, reduced to what the two entry screens have to say. */
export type SignInFailure =
  | { reason: 'wrong' }
  | { reason: 'rate_limited'; seconds: number | undefined }
  /** The password step is too old, so the code cannot be checked any more. */
  | { reason: 'expired' }
  | { reason: 'offline' }
  /** Anything else the server will not do, in its own words. */
  | { reason: 'refused'; message: string }
  | { reason: 'server' }

export type SignInResult = { ok: true; next: 'code' | 'home' } | ({ ok: false } & SignInFailure)

const TIMEOUT_MS = 15_000

export const signIn = (email: string, password: string) =>
  post('/api/auth/sign-in/email', { email, password })

export const verifyCode = (code: string) => post('/api/auth/two-factor/verify-totp', { code })

export const verifyRecoveryCode = (code: string) =>
  post('/api/auth/two-factor/verify-backup-code', { code })

async function post(path: string, body: Record<string, string>): Promise<SignInResult> {
  let response: Response
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return { ok: false, reason: navigator.onLine ? 'server' : 'offline' }
  }
  try {
    const answer = await readAnswer<{ twoFactorRedirect?: boolean }>(response)
    return { ok: true, next: answer.twoFactorRedirect ? 'code' : 'home' }
  } catch (error) {
    const refusal = error as ApiFailure
    // The code is refused unread when this browser is signed in already, in another tab.
    if (refusal.status === 400 && path.includes('/two-factor/')) return { ok: true, next: 'home' }
    return { ok: false, ...failure(refusal) }
  }
}

function failure({ status, field, message, retryAfterSeconds }: ApiFailure): SignInFailure {
  if (status === 429) return { reason: 'rate_limited', seconds: retryAfterSeconds }
  // Without a field it is not the code that is wrong: the password step is over.
  if (status === 401) return { reason: field ? 'wrong' : 'expired' }
  return status >= 500 ? { reason: 'server' } : { reason: 'refused', message }
}
