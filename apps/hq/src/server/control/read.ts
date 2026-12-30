import type { z } from 'zod'
import { log } from '../log'
import { callOps, TIMEOUT_MS } from '../monitor/ops'
import type { Target } from '../monitor/targets'

/**
 * An action may take longer than a read: an announcement is written to many inboxes. For
 * `resendMs` an action without an answer is sent again on the code that allowed it.
 */
export const LIMITS = { readMs: TIMEOUT_MS, actionMs: 15_000, resendMs: 10 * 60_000 }

/** What an app answered, or the status that came instead (`null` without an answer). */
export type Asked<T> = { data: T } | { status: number | null }

/**
 * One read of an app, asked twice at most. Only what the contract names comes back. The answer
 * holds names and addresses, so nothing of it is stored or logged.
 */
export async function askOps<T>(
  target: Target,
  path: string,
  query: Record<string, string | number | undefined>,
  schema: z.ZodType<T>,
  /** The part of the path that is safe to log, when `path` holds an id. */
  logged = path,
): Promise<Asked<T>> {
  const given = Object.entries(query).flatMap(([name, value]) =>
    value === undefined ? [] : [[name, String(value)]],
  )
  const address = `${path}?${new URLSearchParams(given)}`
  let answer = await callOps(target, address, {}, LIMITS.readMs)
  if (answer.status === null || answer.status >= 500) {
    answer = await callOps(target, address, {}, LIMITS.readMs)
  }
  const parsed = answer.error ? null : schema.safeParse(answer.body)
  if (parsed?.success) return { data: parsed.data }
  log('warn', 'ops read failed', {
    app: target.slug,
    read: logged,
    error: answer.error ?? 'contract',
  })
  return { status: answer.status }
}

/** `askOps` for a caller that only needs the answer: `null` when there is none. */
export async function readOps<T>(
  target: Target,
  path: string,
  query: Record<string, string | number | undefined>,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const asked = await askOps(target, path, query, schema)
  return 'data' in asked ? asked.data : null
}
