import type { Heartbeat } from '@badrylabs/contract'
import { Hono } from 'hono'
import { lastBeat } from '../monitor/heartbeat'

/** Outside `/api/v1`: the check on bbserver has no session, and a time gives nothing away. */
export const heartbeatRoutes = new Hono<{ Bindings: Env }>().get('/heartbeat', async (c) => {
  const last = await lastBeat(c.env)
  return c.json({
    lastRunAt: last?.toISOString() ?? null,
    ageSeconds: last ? Math.max(0, Math.round((Date.now() - last.getTime()) / 1000)) : null,
  } satisfies Heartbeat)
})
