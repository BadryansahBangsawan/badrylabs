import type { z } from 'zod'
import { log } from '../log'
import { callOps, TIMEOUT_MS } from '../monitor/ops'
import type { Target } from '../monitor/targets'

/**
 * An action may take longer than a read: an announcement is written to many inboxes. For
 * `resendMs` an action without an answer is sent again on the code that allowed it.
 */
export const LIMITS = { readMs: TIMEOUT_MS, actionMs: 15_000, resendMs: 10 * 60_000 }

/**
 * One read of an app, asked twice at most. Only what the contract names comes back; `null` when
 * the app did not answer or answered something else. The answer holds names and addresses, so
 * nothing of it is stored or logged.
 */
export async function readOps<T>(
  target: Target,
  path: string,
  query: Record<string, string | number | undefined>,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const given = Object.entries(query).flatMap(([name, value]) =>
    value === undefined ? [] : [[name, String(value)]],
  )
  const address = `${path}?${new URLSearchParams(given)}`
  let answer = await callOps(target, address, {}, LIMITS.readMs)
  if (answer.status === null || answer.status >= 500) {
    answer = await callOps(target, address, {}, LIMITS.readMs)
  }
  const parsed = answer.error ? null : schema.safeParse(answer.body)
  if (parsed?.success) return parsed.data
  log('warn', 'ops read failed', {
    app: target.slug,
    read: path,
    error: answer.error ?? 'contract',
  })
  return null
}
