/**
 * How the Android app gets its next version, since it is not in a store. Both answers are public:
 * the app holds no secret, and shows nothing before a sign-in.
 */
import { AndroidRelease, type AndroidReleases } from '@badrylabs/contract'
import { Hono } from 'hono'
import { MIN_APP_VERSION } from '../app-version'
import { fail } from '../http'
import { visitorHash, withinLimit } from '../visitor'

/** Enough for a download that breaks and goes on many times. */
const PER_VISITOR = 60
const HOUR = 3_600_000

export const NEWEST_KEY = 'android/newest.json'
export const packageKey = (versionCode: number | string) => `android/${versionCode}.apk`

export const androidRoutes = new Hono<{ Bindings: Env }>()
  .get('/release', async (c) => {
    const newest = await c.env.RELEASES.get(NEWEST_KEY)
    c.header('cache-control', 'no-store')
    return c.json({
      newest: newest && AndroidRelease.parse(await newest.json()),
      minimum: MIN_APP_VERSION,
    } satisfies AndroidReleases)
  })
  .get('/release/:versionCode{[1-9][0-9]{0,8}}', async (c) => {
    const visitor = await visitorHash(c.env, c.req.header('cf-connecting-ip') ?? '')
    if (!(await withinLimit(c.env, `apk:${visitor}`, PER_VISITOR, HOUR))) {
      c.header('retry-after', '3600')
      return fail(c, 429, 'rate_limited', 'Terlalu sering. Coba lagi sejam lagi.')
    }
    const key = packageKey(c.req.param('versionCode'))
    const file = await c.env.RELEASES.head(key)
    if (!file) return fail(c, 404, 'not_found', 'Versi ini tidak ada.')
    // A download that broke goes on from here. Any other kind of range gets the whole file.
    const from = Number(c.req.header('range')?.match(/^bytes=(\d+)-$/)?.[1] ?? 0)
    if (from >= file.size) {
      return c.body(null, 416, { 'content-range': `bytes */${file.size}` })
    }
    const part = await c.env.RELEASES.get(key, { range: { offset: from } })
    if (!part) return fail(c, 404, 'not_found', 'Versi ini tidak ada.')
    return c.body(part.body, from > 0 ? 206 : 200, {
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=31536000, immutable',
      'content-disposition': `attachment; filename="badrylabs-hq-${c.req.param('versionCode')}.apk"`,
      'content-length': String(file.size - from),
      'content-type': 'application/vnd.android.package-archive',
      etag: file.httpEtag,
      ...(from > 0 && { 'content-range': `bytes ${from}-${file.size - 1}/${file.size}` }),
    })
  })
