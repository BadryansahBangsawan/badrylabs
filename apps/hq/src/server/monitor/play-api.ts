/**
 * What hq reads from Google about an app in Play, signed in as a service account. An answer of
 * `null` means Google has nothing for that app: it is not in Play, or has no report yet. An error
 * carries a status, never a token, the key or words of a stranger.
 *
 * https://developers.google.com/play/developer/reporting/reference/rest/v1beta1/vitals.crashrate
 * https://developers.google.com/play/developer/reporting/reference/rest/v1beta1/vitals.anrrate
 * https://developers.google.com/play/developer/reporting/reference/rest/v1beta1/vitals.errors.issues/search
 * https://developers.google.com/android-publisher/api-ref/rest/v3/reviews/list
 * https://support.google.com/googleplay/android-developer/answer/6135870
 * https://cloud.google.com/storage/docs/json_api/v1/objects/get
 */
import { z } from 'zod'
import { accessToken, forgetAccessTokens, readServiceAccount } from '../google'
import { addDays } from '../wib'

const REPORTING = 'https://playdeveloperreporting.googleapis.com/v1beta1'
const PUBLISHER = 'https://androidpublisher.googleapis.com/androidpublisher/v3'
const STORAGE = 'https://storage.googleapis.com/storage/v1'
const SCOPES = {
  [REPORTING]: 'https://www.googleapis.com/auth/playdeveloperreporting',
  [PUBLISHER]: 'https://www.googleapis.com/auth/androidpublisher',
  [STORAGE]: 'https://www.googleapis.com/auth/devstorage.read_only',
}
type Api = keyof typeof SCOPES

const TIMEOUT_MS = 10_000
/** A monthly overview has one line a day; anything far larger is not one. */
const MAX_REPORT_BYTES = 1_000_000
const REVIEW_PAGES = 5
const TITLE_LENGTH = 120
const TEXT_LENGTH = 500
/** The time zone Google's daily vitals are counted in, the only one it takes. */
const VITALS_ZONE = 'America/Los_Angeles'
const ISSUE_DAYS = 28
const TOP_CRASHES = 5

const ANDROID: Record<string, string> = {
  24: '7.0',
  25: '7.1',
  26: '8.0',
  27: '8.1',
  28: '9',
  29: '10',
  30: '11',
  31: '12',
  32: '12L',
  33: '13',
  34: '14',
  35: '15',
  36: '16',
}

/** An error whose message is safe to log. */
export class PlayError extends Error {
  override name = 'PlayError'
}

async function call(
  env: Env,
  api: Api,
  path: string,
  body?: object,
): Promise<Response | undefined> {
  const account = readServiceAccount(env.PLAY_SERVICE_ACCOUNT ?? '', 'play', {})
  const token = await accessToken(account, SCOPES[api], 'play', fetch, Date.now())
  const response = await fetch(`${api}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      ...(body && { 'content-type': 'application/json' }),
    },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status === 404) return undefined
  if (response.status === 401) forgetAccessTokens()
  if (!response.ok) throw new PlayError(`play http ${response.status}`)
  return response
}

async function json<T>(
  schema: z.ZodType<T>,
  env: Env,
  api: Api,
  path: string,
  body?: object,
): Promise<T | null> {
  const response = await call(env, api, path, body)
  return response ? schema.parse(await response.json()) : null
}

const DateTime = z.object({ year: z.int(), month: z.int(), day: z.int() })
const dayOf = ({ year, month, day }: z.infer<typeof DateTime>) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
const partsOf = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return { year, month, day }
}

const MetricSet = z.object({
  freshnessInfo: z
    .object({
      freshnesses: z
        .array(z.object({ aggregationPeriod: z.string(), latestEndTime: DateTime.optional() }))
        .optional(),
    })
    .optional(),
})
const Rows = z.object({
  rows: z
    .array(
      z.object({
        metrics: z
          .array(z.object({ decimalValue: z.object({ value: z.string() }).optional() }))
          .optional(),
      }),
    )
    .optional(),
})

const VITALS = {
  crash: ['crashRateMetricSet', 'userPerceivedCrashRate7dUserWeighted'],
  anr: ['anrRateMetricSet', 'userPerceivedAnrRate7dUserWeighted'],
} as const

/** The share of daily users who saw one, weighted over seven days, and the day it runs to. */
export async function vitalRate(env: Env, app: string, kind: keyof typeof VITALS) {
  const [set, metric] = VITALS[kind]
  const path = `/apps/${app}/${set}`
  const info = await json(MetricSet, env, REPORTING, path)
  const end = info?.freshnessInfo?.freshnesses?.find(
    (each) => each.aggregationPeriod === 'DAILY',
  )?.latestEndTime
  if (!end) return null
  // The end is the first moment that is not in the data.
  const day = addDays(dayOf(end), -1)
  const at = (date: string) => ({ ...partsOf(date), timeZone: { id: VITALS_ZONE } })
  const answer = await json(Rows, env, REPORTING, `${path}:query`, {
    timelineSpec: { aggregationPeriod: 'DAILY', startTime: at(day), endTime: at(dayOf(end)) },
    metrics: [metric],
  })
  const value = Number(answer?.rows?.[0]?.metrics?.[0]?.decimalValue?.value ?? Number.NaN)
  return value >= 0 && value <= 1 ? { day, value } : null
}

const Issues = z.object({
  errorIssues: z
    .array(
      z.object({
        type: z.string().optional(),
        cause: z.string().optional(),
        location: z.string().optional(),
        distinctUsers: z.string().optional(),
        lastOsVersion: z.object({ apiLevel: z.string().optional() }).optional(),
        lastAppVersion: z.object({ versionCode: z.string().optional() }).optional(),
      }),
    )
    .optional(),
})

export interface Crash {
  title: string
  androidVersion: string
  appVersion: string
  people: number
}

/** The crashes that reached the most people in the last four weeks. */
export async function topCrashes(env: Env, app: string, now: Date): Promise<Crash[] | null> {
  const today = now.toISOString().slice(0, 10)
  const query = new URLSearchParams({
    filter: 'errorIssueType = CRASH',
    orderBy: 'distinctUsers desc',
    pageSize: String(TOP_CRASHES),
  })
  for (const [end, date] of [
    ['startTime', addDays(today, -ISSUE_DAYS)],
    ['endTime', today],
  ] as const) {
    for (const [part, value] of Object.entries(partsOf(date))) {
      query.set(`interval.${end}.${part}`, String(value))
    }
  }
  const answer = await json(Issues, env, REPORTING, `/apps/${app}/errorIssues:search?${query}`)
  if (!answer) return null
  return (answer.errorIssues ?? []).map((issue) => {
    const level = issue.lastOsVersion?.apiLevel
    const build = issue.lastAppVersion?.versionCode
    const title = [issue.cause, issue.location].filter(Boolean).join(' · ') || 'Crash tanpa nama'
    return {
      title: cut(title, TITLE_LENGTH),
      androidVersion: level ? (ANDROID[level] ?? `API ${level}`) : '',
      // Play names a build by its number only.
      appVersion: build ? cut(`build ${build}`, 30) : '',
      people: Number(issue.distinctUsers ?? 0) || 0,
    }
  })
}

/** By code points, so a cut never leaves half a character. */
const cut = (text: string, length: number) => Array.from(text).slice(0, length).join('')

// Only what is kept is read: the writer's name never enters hq.
const ReviewPage = z.object({
  reviews: z
    .array(
      z.object({
        reviewId: z.string().min(1).max(200),
        comments: z
          .array(
            z.object({
              userComment: z
                .object({
                  text: z.string().optional(),
                  lastModified: z.object({ seconds: z.coerce.number().int().positive() }),
                  starRating: z.int().min(1).max(5),
                  appVersionName: z.string().optional(),
                })
                .optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
  tokenPagination: z.object({ nextPageToken: z.string().optional() }).optional(),
})

export interface Review {
  reviewId: string
  stars: number
  text: string
  version: string
  at: number
}

/** The reviews written or changed in the last week, which is all Play hands out. */
export async function recentReviews(env: Env, app: string): Promise<Review[] | null> {
  const found: Review[] = []
  let token: string | undefined
  for (let page = 0; page < REVIEW_PAGES; page++) {
    const query = new URLSearchParams({ maxResults: '100', ...(token && { token }) })
    const answer = await json(ReviewPage, env, PUBLISHER, `/applications/${app}/reviews?${query}`)
    if (!answer) return null
    for (const { reviewId, comments } of answer.reviews ?? []) {
      const written = comments?.find((each) => each.userComment)?.userComment
      if (!written) continue
      found.push({
        reviewId,
        stars: written.starRating,
        // Play puts a title and a tab before the text.
        text: cut((written.text ?? '').replace(/\s+/g, ' ').trim(), TEXT_LENGTH),
        version: cut(written.appVersionName ?? '', 30),
        at: written.lastModified.seconds * 1000,
      })
    }
    token = answer.tokenPagination?.nextPageToken
    if (!token) break
  }
  return found
}

/** The reports are UTF-16 with a byte order mark. */
function decode(bytes: Uint8Array) {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8'
  return new TextDecoder(encoding).decode(bytes)
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]]
  let field = ''
  let quoted = false
  const end = () => {
    rows.at(-1)?.push(field)
    field = ''
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char !== '"') field += char
      else if (text[i + 1] === '"') field += text[++i]
      else quoted = false
    } else if (char === '"') quoted = true
    else if (char === ',') end()
    else if (char === '\n') {
      end()
      rows.push([])
    } else if (char !== '\r') field += char
  }
  if (quoted) throw new PlayError('play report is not a CSV file')
  if (field || rows.at(-1)?.length) end()
  return rows.filter((row) => row.length > 0)
}

const REPORTS = {
  // The documentation and the files name this column differently.
  installs: ['Installs on active devices', 'Active Device Installs'],
  rating: ['Total Average Rating'],
}
export type ReportKind = keyof typeof REPORTS

/** One number per day of a month, from the overview report in the Cloud Storage bucket. */
export async function monthlyReport(env: Env, app: string, kind: ReportKind, month: string) {
  const bucket = (env.PLAY_REPORTS_BUCKET ?? '').replace(/^gs:\/\//, '').replace(/\/+$/, '')
  const folder = kind === 'installs' ? 'installs' : 'ratings'
  const name = `stats/${folder}/${folder}_${app}_${month.replace('-', '')}_overview.csv`
  const response = await call(
    env,
    STORAGE,
    `/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(name)}?alt=media`,
  )
  if (!response) return null
  if (Number(response.headers.get('content-length') ?? 0) > MAX_REPORT_BYTES) {
    throw new PlayError('play report is too large')
  }
  const [head = [], ...rows] = parseCsv(decode(new Uint8Array(await response.arrayBuffer())))
  const date = head.indexOf('Date')
  const column = head.findIndex((title) => REPORTS[kind].includes(title))
  if (date < 0 || column < 0) throw new PlayError('play report lacks its columns')
  return rows.flatMap((row) => {
    const day = row[date] ?? ''
    const value = row[column]?.trim() ? Number(row[column]) : Number.NaN
    // A rating of zero is how "no rating yet" reads.
    const fits = kind === 'rating' ? value >= 1 && value <= 5 : value >= 0
    return /^\d{4}-\d{2}-\d{2}$/.test(day) && fits ? [{ day, value }] : []
  })
}
