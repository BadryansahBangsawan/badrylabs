import { createDb, schema } from '@badrylabs/db'
import { asc } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetAccessTokens } from '../src/server/google'
import { runTick } from '../src/server/monitor/jobs'
import { type PlayStore, syncPlay } from '../src/server/monitor/play'
import { readSetting } from '../src/server/site'
import { at, freshDatabase, monitorEnv, NOW } from './monitor-env'
import { type Google, googleFetch, normal, review, serviceAccount } from './play-google'

let secret: string
let google: Google
let logged: string[]

beforeAll(async () => {
  secret = await serviceAccount()
})
beforeEach(async () => {
  await freshDatabase()
  forgetAccessTokens()
  google = normal()
  logged = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(googleFetch(() => google))
  vi.spyOn(console, 'error').mockImplementation((line) => void logged.push(String(line)))
})
afterEach(() => vi.restoreAllMocks())

const env = (extra: Partial<Env> = {}) =>
  monitorEnv(undefined, {
    PLAY_SERVICE_ACCOUNT: secret,
    PLAY_REPORTS_BUCKET: 'pubsite_prod_rev_1',
    ...extra,
  })
/** A run on a later WIB day than the one before it. */
const sync = (daysLater = 0) => syncPlay(env(), at(daysLater * 1440))
const db = () => createDb(env().DB)
const metrics = async () =>
  (
    await db()
      .select()
      .from(schema.dailyMetrics)
      .orderBy(asc(schema.dailyMetrics.metric), asc(schema.dailyMetrics.day))
  ).map((row) => `${row.app} ${row.metric} ${row.day} ${row.value}`)
const reviews = () => db().select().from(schema.playReviews)
const alerts = () => db().select().from(schema.alerts)
const events = () => db().select().from(schema.events)
const stored = async () => (await readSetting(env(), 'play')) as PlayStore

const WHOLE = [
  'catatkerja anr_rate 2026-12-27 0.001',
  'catatkerja crash_rate 2026-12-27 0.004',
  'catatkerja installs 2026-12-23 140',
  'catatkerja installs 2026-12-24 142',
  'catatkerja rating 2026-12-23 4.5',
  'catatkerja rating 2026-12-24 4.6',
]

describe('the daily read of Play', () => {
  it('keeps each number under the day Google says it runs to', async () => {
    expect(await sync()).toBe(true)
    expect(await metrics()).toEqual(WHOLE)
    expect((await stored()).crashes?.catatkerja).toEqual([
      {
        title: 'java.lang.IllegalStateException · id.catatkerja.app.MainActivity.onCreate',
        androidVersion: '9',
        appVersion: 'build 1016',
        people: 5,
      },
    ])
    expect(await reviews()).toEqual([
      {
        app: 'catatkerja',
        reviewId: 'gp:5',
        stars: 5,
        text: 'Bagus, absen jadi nggak ribet.',
        version: '0.3.0',
        at: new Date('2026-12-28T03:00:00Z'),
      },
    ])
    expect(JSON.stringify([await reviews(), await events()])).not.toContain('Rahasia')
  })

  it('asks with narrow scopes, one token for each', async () => {
    await sync()
    expect(google.scopes.sort()).toEqual([
      'https://www.googleapis.com/auth/androidpublisher',
      'https://www.googleapis.com/auth/devstorage.read_only',
      'https://www.googleapis.com/auth/playdeveloperreporting',
    ])
  })

  it('changes nothing when it runs twice, and asks once a day', async () => {
    await sync()
    const before = [await metrics(), await reviews(), await events(), await alerts()]
    google.asked = []
    expect(await syncPlay(env(), at(60))).toBeUndefined()
    expect(google.asked).toEqual([])
    expect(await sync(1)).toBe(true)
    expect([await metrics(), await reviews(), await events(), await alerts()]).toEqual(before)
  })

  it('asks nothing without the key, and stores no zero', async () => {
    expect(await syncPlay(monitorEnv(), NOW)).toBeUndefined()
    expect(google.asked).toEqual([])
    expect(await metrics()).toEqual([])
  })

  it('leaves installs and rating out without the bucket', async () => {
    expect(await syncPlay(env({ PLAY_REPORTS_BUCKET: undefined }), NOW)).toBe(true)
    expect((await metrics()).map((row) => row.split(' ')[1])).toEqual(['anr_rate', 'crash_rate'])
  })

  it('treats an app that is not in Play as no failure', async () => {
    expect(await sync()).toBe(true)
    expect(google.asked.some((url) => url.href.includes('id.catatsaldo.app'))).toBe(true)
    expect(logged).toEqual([])
  })

  it('leaves a line in the log when an app has no report at all', async () => {
    const lines: string[] = []
    vi.spyOn(console, 'warn').mockImplementation((line) => void lines.push(String(line)))
    await sync()
    const missing = lines.map((line) => JSON.parse(line)).filter((line) => line.kind)
    expect(missing).toEqual([
      { message: 'play_report_missing', app: 'catatsaldo', kind: 'installs' },
      { message: 'play_report_missing', app: 'catatsaldo', kind: 'rating' },
    ])
  })

  it.each([401, 403, 429, 500])('keeps the good values when Google answers %i', async (status) => {
    await sync()
    const before = await metrics()
    google.broken = { 'googleapis.com/': () => new Response('{}', { status }) }
    // The token is kept, so only the calls behind it fail.
    expect(await sync(1)).toBe(false)
    expect(await metrics()).toEqual(before)
    expect((await stored()).crashes?.catatkerja).toHaveLength(1)
    expect(logged.join()).toContain(`play http ${status}`)
  })

  it.each([
    ['the token is refused', () => new Response('{}', { status: 401 })],
    ['the answer takes too long', () => Promise.reject(new DOMException('x', 'TimeoutError'))],
  ])('reports a failure when %s', async (_, answer) => {
    google.broken = { token: answer }
    expect(await sync()).toBe(false)
    expect(await metrics()).toEqual([])
    // A failed day is read again the next hour.
    google.broken = {}
    expect(await syncPlay(env(), at(60))).toBe(true)
  })

  it.each([
    ['no columns it knows', 'a,b\r\n1,2\r\n'],
    ['an unclosed quote', 'Date,Total Average Rating\r\n"2026-12-24,4'],
    ['a page instead of a file', '<html>'],
  ])('lets one broken report with %s empty nothing else', async (_, text) => {
    google.broken = { '/ratings/': () => new Response(text) }
    expect(await sync()).toBe(false)
    expect(await metrics()).toEqual(WHOLE.filter((row) => !row.includes(' rating ')))
    expect(await reviews()).toHaveLength(1)
  })

  it('reads a report that is plain UTF-8 too', async () => {
    google.broken = {
      '/ratings/': () => new Response('Date,"Total Average Rating"\n2026-12-20,"3.25"\n'),
    }
    await sync()
    expect(await metrics()).toContain('catatkerja rating 2026-12-20 3.25')
  })
})

describe('reviews', () => {
  const low = (stars: number, text = 'Gagal masuk\tTidak bisa absen') =>
    review('gp:1', stars, text, '2026-12-28T05:00:00Z')

  it('opens one alert and one event for a low rating', async () => {
    google.reviews = [low(2)]
    await sync()
    await sync(1)
    expect(await alerts()).toMatchObject([
      {
        key: 'review:catatkerja:gp:1',
        kind: 'low_review',
        app: 'catatkerja',
        title: 'Ulasan bintang 2 di CatatKerja',
        closedAt: null,
      },
    ])
    expect(await events()).toMatchObject([
      { kind: 'review', app: 'catatkerja', detail: { label: 'Ulasan bintang 2' } },
    ])
    // The words of a stranger go to no message.
    expect(JSON.stringify(await alerts())).not.toContain('absen')
  })

  // The switch in Pengaturan reads "Ulasan bintang 1–3".
  it('tells about three stars, not about four', async () => {
    google.reviews = [low(4)]
    await sync()
    expect(await alerts()).toEqual([])
    google.reviews = [low(3)]
    await sync(1)
    expect(await alerts()).toHaveLength(1)
  })

  it('replaces a changed review and closes its alert without a message', async () => {
    google.reviews = [low(1)]
    await sync()
    google.reviews = [review('gp:1', 4, 'Sudah beres', '2026-12-29T01:00:00Z')]
    await sync(1)
    expect(await reviews()).toMatchObject([{ stars: 4, text: 'Sudah beres' }])
    const [alert] = await alerts()
    expect(alert?.closedAt).not.toBeNull()
    expect(alert?.closedSentAt).not.toBeNull()
    expect(alert?.pushClosedSentAt).not.toBeNull()
    google.reviews = [review('gp:1', 1, 'Rusak lagi', '2026-12-30T01:00:00Z')]
    await sync(2)
    expect(await alerts()).toHaveLength(1)
  })

  it('cuts a long text and drops what is not a written review', async () => {
    google.reviews = [low(5, 'a'.repeat(2000)), { reviewId: 'gp:2', comments: [] }]
    await sync()
    const rows = await reviews()
    expect(rows).toHaveLength(1)
    expect(rows[0]?.text).toHaveLength(500)
    expect(logged.join()).not.toContain('aaaa')
  })

  it('removes a review after twelve months, also without the key', async () => {
    const old = { app: 'catatkerja', stars: 5, text: 't', version: '1' }
    await db()
      .insert(schema.playReviews)
      .values([
        { ...old, reviewId: 'old', at: new Date('2025-12-28T00:00:00Z') },
        { ...old, reviewId: 'kept', at: new Date('2026-01-02T00:00:00Z') },
      ])
    await syncPlay(monitorEnv(), NOW)
    expect((await reviews()).map((row) => row.reviewId)).toEqual(['kept'])
  })

  it('cuts the title of a crash', async () => {
    google.issues = [{ type: 'CRASH', cause: 'x'.repeat(500), distinctUsers: '1' }]
    await sync()
    expect((await stored()).crashes?.catatkerja).toMatchObject([
      { title: 'x'.repeat(120), androidVersion: '', appVersion: '' },
    ])
  })
})

describe('the job', () => {
  it('tells the owner after two failures in a row', async () => {
    google.broken = { '/reviews': () => new Response('{}', { status: 403 }) }
    const tick = { ...env(), ALERTS: { send: async () => {} } as unknown as Env['ALERTS'] }
    await runTick(tick, at(0))
    expect((await alerts()).filter((a) => a.kind === 'job_failed')).toEqual([])
    await runTick(tick, at(60))
    expect((await alerts()).filter((a) => a.kind === 'job_failed')).toMatchObject([
      { key: 'job:play', title: 'Data Play gagal dibaca' },
    ])
  })
})
