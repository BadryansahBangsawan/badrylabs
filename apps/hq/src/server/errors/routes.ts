/**
 * The public doors for error reports: `/api/errors` of the dashboard, `/api/errors/android` of the
 * app, and `/api/public/errors`, which only web's Worker reaches. None needs a sign-in, so all are
 * small and limited.
 */
import { AndroidCrash, ErrorReport, SiteErrorReport } from '@badrylabs/contract'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { fail } from '../http'
import { notFound } from '../not-found'
import { visitorHash, withinLimit } from '../visitor'
import { type ErrorFrom, recordError } from './store'

const PER_VISITOR = 10
const IN_TOTAL = 200
const HOUR = 3_600_000

type Ctx = Context<{ Bindings: Env }>

const tooBig = bodyLimit({
  maxSize: 4 * 1024,
  onError: (c) => fail(c, 400, 'invalid_request', 'Laporannya kepanjangan.'),
})

async function take(c: Ctx, report: ErrorFrom | null, ip: string | null) {
  if (!report) return fail(c, 400, 'invalid_request', 'Laporannya tidak dikenal.')
  // The visitor first: one who floods must not use up what is left for the others.
  const within =
    (ip === null ||
      (await withinLimit(c.env, `error:${await visitorHash(c.env, ip)}`, PER_VISITOR, HOUR))) &&
    // Each side has its own total, so a flood from browsers leaves the servers heard.
    (await withinLimit(c.env, `error:all:${report.side}`, IN_TOTAL, HOUR))
  if (!within) {
    c.header('retry-after', '3600')
    return fail(c, 429, 'rate_limited', 'Terlalu sering. Coba lagi sejam lagi.')
  }
  await recordError(c.env, report)
  return c.body(null, 204)
}

const body = (c: Ctx) => c.req.json().catch(() => null)

export const errorRoutes = new Hono<{ Bindings: Env }>()
  .post('/', tooBig, async (c) => {
    if (c.req.header('sec-fetch-site') === 'cross-site') return notFound()
    const report = ErrorReport.safeParse(await body(c)).data
    const ip = c.req.header('cf-connecting-ip') ?? ''
    return take(c, report ? { ...report, app: 'hq', side: 'browser' } : null, ip)
  })
  .post('/android', tooBig, async (c) => {
    const crash = AndroidCrash.safeParse(await body(c)).data
    const report = crash && {
      app: 'hq' as const,
      side: 'app' as const,
      message: crash.kinds.join(' < '),
      script: crash.place,
      line: crash.line,
      path: `Android ${crash.android}`,
      version: crash.versionName,
    }
    return take(c, report ?? null, c.req.header('cf-connecting-ip') ?? '')
  })

export const siteErrorRoutes = new Hono<{ Bindings: Env }>().post('/', tooBig, async (c) => {
  const report = SiteErrorReport.safeParse(await body(c)).data
  // web's own errors have no visitor behind them.
  const ip = report?.side === 'server' ? null : (c.req.header('x-client-ip') ?? '')
  return take(c, report ? { ...report, app: 'web' } : null, ip)
})
