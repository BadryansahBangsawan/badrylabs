import { sha256 } from './http'

/** The same request and token give the same id, so asking twice about one token is allowed. */
async function attemptId(seed: string): Promise<string> {
  const h = await sha256(seed)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`
}

/** Throws when Turnstile cannot be asked; a story is never taken unchecked. */
export async function passesTurnstile(env: Env, token: string, ip: string, key: string) {
  if (!env.TURNSTILE_SECRET_KEY) throw new Error('TURNSTILE_SECRET_KEY is not set')
  const body = new URLSearchParams({
    secret: env.TURNSTILE_SECRET_KEY,
    response: token,
    idempotency_key: await attemptId(`${key}\n${token}`),
    ...(ip && { remoteip: ip }),
  })
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`Turnstile answered ${response.status}`)
  return (await response.json<{ success: boolean }>()).success
}
