import type { ApiError, ErrorCode } from '@badrylabs/contract'
import type { Context } from 'hono'

type Status = 400 | 403 | 404 | 409 | 422 | 429 | 500 | 503

/** Answers in the one error shape of the API. */
export const fail = (
  c: Context,
  status: Status,
  code: ErrorCode,
  message: string,
  field?: string,
) => c.json({ error: { code, message, field } } satisfies ApiError, status)

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
