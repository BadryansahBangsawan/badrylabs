/** The sign-in calls of Better Auth, reduced to what the two entry screens have to say. */
export type SignInFailure =
  | { reason: 'wrong' }
  | { reason: 'rate_limited'; minutes: number | null }
  /** The password step is too old, so the code cannot be checked any more. */
  | { reason: 'expired' }
  | { reason: 'offline' }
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
  const answer: unknown = await response.json().catch(() => null)
  if (response.ok) {
    const needsCode = isRecord(answer) && answer.twoFactorRedirect === true
    return { ok: true, next: needsCode ? 'code' : 'home' }
  }
  return { ok: false, ...failure(response, answer) }
}

function failure(response: Response, answer: unknown): SignInFailure {
  if (response.status === 429) {
    const header = response.headers.get('retry-after') ?? response.headers.get('x-retry-after')
    const seconds = Number(header)
    return { reason: 'rate_limited', minutes: seconds > 0 ? Math.ceil(seconds / 60) : null }
  }
  if (errorCode(answer) === 'INVALID_TWO_FACTOR_COOKIE') return { reason: 'expired' }
  return { reason: response.status >= 500 ? 'server' : 'wrong' }
}

/** Better Auth answers `{ code }`, the rest of the API `{ error: { code } }`. */
function errorCode(answer: unknown): unknown {
  if (!isRecord(answer)) return undefined
  return isRecord(answer.error) ? answer.error.code : answer.code
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
