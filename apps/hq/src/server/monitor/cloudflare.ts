/**
 * Cloudflare use from the GraphQL Analytics API, one request per product and hour, and the two
 * alerts that follow from it. Each product keeps its last good value and the time it was read.
 *
 * Datasets:
 * https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/
 * https://developers.cloudflare.com/d1/observability/metrics-analytics/
 * https://developers.cloudflare.com/kv/observability/metrics-analytics/
 * https://developers.cloudflare.com/r2/platform/metrics-analytics/
 */
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, eq, gte, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { readSetting, writeSetting } from '../site'
import { raise, resolve } from './alerts'
import { APP_RESOURCES, LIMITS, type QuotaKey } from './plan'

const ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql'
const HOUR = 3_600_000
const DAY = 24 * HOUR

const count = z.number().nonnegative()
const rows = <S extends z.ZodRawShape>(shape: S) => z.array(z.object(shape))

const Invocations = rows({
  sum: z.object({ requests: count, errors: count }),
  quantiles: z.object({ cpuTimeP50: count, cpuTimeP99: count }),
  dimensions: z.object({ scriptName: z.string() }),
})
const WorkersAnswer = z.object({
  hour: Invocations,
  day: Invocations,
  usual: Invocations,
  month: Invocations,
})
const D1Answer = z.object({
  rows: rows({
    sum: z.object({ rowsRead: count, rowsWritten: count }),
    dimensions: z.object({ databaseId: z.string() }),
  }),
  storage: rows({
    max: z.object({ databaseSizeBytes: count }),
    dimensions: z.object({ databaseId: z.string() }),
  }),
})
const operations = rows({
  sum: z.object({ requests: count }),
  dimensions: z.object({ actionType: z.string() }),
})
const KvAnswer = z.object({
  operations,
  storage: rows({
    max: z.object({ byteCount: count }),
    dimensions: z.object({ namespaceId: z.string() }),
  }),
})
const R2Answer = z.object({
  operations,
  storage: rows({
    max: z.object({ payloadSize: count, metadataSize: count }),
    dimensions: z.object({ bucketName: z.string() }),
  }),
})

// https://developers.cloudflare.com/r2/pricing/#class-a-operations; deleting is free.
const CLASS_A = new Set([
  'ListBuckets',
  'PutBucket',
  'ListObjects',
  'PutObject',
  'CopyObject',
  'CompleteMultipartUpload',
  'CreateMultipartUpload',
  'LifecycleStorageTierTransition',
  'ListMultipartUploads',
  'UploadPart',
  'UploadPartCopy',
  'ListParts',
  'PutBucketEncryption',
  'PutBucketCors',
  'PutBucketLifecycleConfiguration',
])
const CLASS_B = new Set([
  'HeadBucket',
  'HeadObject',
  'GetObject',
  'UsageSummary',
  'GetBucketEncryption',
  'GetBucketLocation',
  'GetBucketCors',
  'GetBucketLifecycleConfiguration',
])

export interface Traffic {
  requests: number
  errors: number
}
export interface CloudflareUse {
  workers?: {
    at: string
    /** Per script: the current UTC month, the last 24 hours and the last hour. */
    month: Record<string, Traffic>
    day: Record<string, Traffic>
    hour: Record<string, Traffic>
    /** The seven days before the last hour. */
    usual: Record<string, Traffic>
    /** Microseconds per invocation over the month. */
    cpu: Record<string, { p50: number; p99: number }>
  }
  d1?: {
    at: string
    rows: Record<string, { read: number; written: number }>
    bytes: Record<string, number>
  }
  kv?: { at: string; reads: number; writes: number; deletes: number; lists: number; bytes: number }
  r2?: { at: string; classA: number; classB: number; bytes: Record<string, number> }
  /** The usual error share of a script when its alert opened. */
  usualAtOpening?: Record<string, number>
}

async function ask<T>(env: Env, schemaOf: z.ZodType<T>, body: string): Promise<T> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.CLOUDFLARE_ANALYTICS_TOKEN}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      query: `query ($account: string!) { viewer { accounts(filter: { accountTag: $account }) { ${body} } } }`,
      variables: { account: env.CLOUDFLARE_ACCOUNT_ID },
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`Cloudflare answered ${response.status}`)
  const answer = z
    .object({
      data: z.object({ viewer: z.object({ accounts: z.tuple([schemaOf]) }) }).nullish(),
      errors: z.array(z.unknown()).nullish(),
    })
    .parse(await response.json())
  const part = answer.data?.viewer.accounts[0]
  if (answer.errors?.length || !part) throw new Error('Cloudflare refused the query')
  return part as T
}

const add = <K extends string>(into: Record<K, number>, key: K, value: number) => {
  into[key] = (into[key] ?? 0) + value
}

const byScript = (list: z.infer<typeof Invocations>): Record<string, Traffic> =>
  Object.fromEntries(list.map((row) => [row.dimensions.scriptName, row.sum]))

async function readWorkers(env: Env, now: Date, at: string) {
  const invocations = (alias: string, from: number, to: number) =>
    `${alias}: workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: "${new Date(from).toISOString()}", datetime_leq: "${new Date(to).toISOString()}" }) { sum { requests errors } quantiles { cpuTimeP50 cpuTimeP99 } dimensions { scriptName } }`
  const end = now.getTime()
  const read = await ask(
    env,
    WorkersAnswer,
    [
      invocations('hour', end - HOUR, end),
      invocations('day', end - DAY, end),
      invocations('usual', end - HOUR - 7 * DAY, end - HOUR),
      invocations('month', monthStart(now).getTime(), end),
    ].join(' '),
  )
  return {
    at,
    month: byScript(read.month),
    day: byScript(read.day),
    hour: byScript(read.hour),
    usual: byScript(read.usual),
    cpu: Object.fromEntries(
      read.month.map((row) => [
        row.dimensions.scriptName,
        { p50: row.quantiles.cpuTimeP50, p99: row.quantiles.cpuTimeP99 },
      ]),
    ),
  }
}

const dateOf = (time: number) => new Date(time).toISOString().slice(0, 10)
const monthStart = (now: Date) => new Date(`${now.toISOString().slice(0, 7)}-01T00:00:00Z`)
const dates = (from: number, to: number) => `date_geq: "${dateOf(from)}", date_leq: "${dateOf(to)}"`
const times = (from: number, to: number) =>
  `datetime_geq: "${new Date(from).toISOString()}", datetime_leq: "${new Date(to).toISOString()}"`

/** The newest value per resource; the answer is ordered newest first. */
function newest<T>(list: T[], key: (row: T) => string, value: (row: T) => number) {
  const found: Record<string, number> = {}
  for (const row of list) found[key(row)] ??= value(row)
  return found
}

async function readD1(env: Env, now: Date, at: string) {
  const end = now.getTime()
  const read = await ask(
    env,
    D1Answer,
    `rows: d1AnalyticsAdaptiveGroups(limit: 10000, filter: { ${dates(monthStart(now).getTime(), end)} }) { sum { rowsRead rowsWritten } dimensions { databaseId } }
     storage: d1StorageAdaptiveGroups(limit: 10000, filter: { ${dates(end - DAY, end)} }, orderBy: [date_DESC]) { max { databaseSizeBytes } dimensions { databaseId date } }`,
  )
  return {
    at,
    rows: Object.fromEntries(
      read.rows.map((row) => [
        row.dimensions.databaseId,
        { read: row.sum.rowsRead, written: row.sum.rowsWritten },
      ]),
    ),
    bytes: newest(
      read.storage,
      (row) => row.dimensions.databaseId,
      (row) => row.max.databaseSizeBytes,
    ),
  }
}

async function readKv(env: Env, now: Date, at: string) {
  const end = now.getTime()
  const read = await ask(
    env,
    KvAnswer,
    `operations: kvOperationsAdaptiveGroups(limit: 10000, filter: { ${dates(monthStart(now).getTime(), end)} }) { sum { requests } dimensions { actionType } }
     storage: kvStorageAdaptiveGroups(limit: 10000, filter: { ${dates(end - DAY, end)} }, orderBy: [date_DESC]) { max { byteCount } dimensions { namespaceId date } }`,
  )
  const done: Record<string, number> = {}
  for (const row of read.operations) add(done, row.dimensions.actionType, row.sum.requests)
  const bytes = newest(
    read.storage,
    (row) => row.dimensions.namespaceId,
    (row) => row.max.byteCount,
  )
  return {
    at,
    reads: done.read ?? 0,
    writes: done.write ?? 0,
    deletes: done.delete ?? 0,
    lists: done.list ?? 0,
    bytes: total(Object.values(bytes)),
  }
}

async function readR2(env: Env, now: Date, at: string) {
  const end = now.getTime()
  const read = await ask(
    env,
    R2Answer,
    `operations: r2OperationsAdaptiveGroups(limit: 10000, filter: { ${times(monthStart(now).getTime(), end)} }) { sum { requests } dimensions { actionType } }
     storage: r2StorageAdaptiveGroups(limit: 10000, filter: { ${times(end - DAY, end)} }, orderBy: [datetime_DESC]) { max { payloadSize metadataSize } dimensions { bucketName datetime } }`,
  )
  const classOf = (names: Set<string>) =>
    total(
      read.operations
        .filter((row) => names.has(row.dimensions.actionType))
        .map((row) => row.sum.requests),
    )
  return {
    at,
    classA: classOf(CLASS_A),
    classB: classOf(CLASS_B),
    bytes: newest(
      read.storage,
      (row) => row.dimensions.bucketName,
      (row) => row.max.payloadSize + row.max.metadataSize,
    ),
  }
}

const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0)

/*
 * Errors are up when, in the last hour, a Worker had at least 100 requests and an error share of at
 * least 2% and three times its own share of the seven days before. Fewer requests say nothing (one
 * failure of ten is 10%), the floor keeps a Worker that never fails from alerting on two errors,
 * and the factor lets a noisy Worker have its noise. It is over below half of that, so a share
 * that hovers at the line does not open and close all day.
 */
const MIN_REQUESTS = 100
const shareOf = (traffic?: Traffic) => (traffic?.requests ? traffic.errors / traffic.requests : 0)
const percent = (share: number) => `${(share * 100).toFixed(1).replace('.', ',')}%`

async function judgeErrors(db: Db, now: Date, use: CloudflareUse) {
  if (!use.workers) return
  const { alerts } = schema
  const usualAtOpening = { ...use.usualAtOpening }
  for (const [app, { workers }] of Object.entries(APP_RESOURCES)) {
    for (const script of workers) {
      const key = `errors:${script}`
      const hour = use.workers.hour[script]
      const share = shareOf(hour)
      const enough = (hour?.requests ?? 0) >= MIN_REQUESTS
      const [open] = await db
        .select({ id: alerts.id })
        .from(alerts)
        .where(and(eq(alerts.key, key), isNull(alerts.closedAt)))
      // While an alert is open the usual level stays what it was before the trouble.
      const usual = (open && usualAtOpening[script]) ?? shareOf(use.workers.usual[script])
      const line = Math.max(0.02, 3 * usual)
      if (!open && enough && share >= line) {
        usualAtOpening[script] = usual
        await raise(db, now, {
          key,
          kind: 'errors_up',
          app: app as keyof typeof APP_RESOURCES,
          title: `Error ${script} naik`,
          detail: `${percent(share)} dari ${hour?.requests} permintaan sejam terakhir, biasanya ${percent(usual)}.`,
        })
      } else if (open && (!hour?.errors || (enough && share < line / 2))) {
        await resolve(db, now, key)
        delete usualAtOpening[script]
      }
    }
  }
  use.usualAtOpening = usualAtOpening
}

/** What the whole account used of each limit; a part never read is left out. */
function accountUse({ workers, d1, kv, r2 }: CloudflareUse): Partial<Record<QuotaKey, number>> {
  return {
    ...(workers && { requests: total(Object.values(workers.month).map((t) => t.requests)) }),
    ...(d1 && {
      rowsRead: total(Object.values(d1.rows).map((r) => r.read)),
      rowsWritten: total(Object.values(d1.rows).map((r) => r.written)),
      database: total(Object.values(d1.bytes)),
    }),
    ...(kv && {
      kvReads: kv.reads,
      kvWrites: kv.writes,
      kvDeletes: kv.deletes,
      kvLists: kv.lists,
      kvBytes: kv.bytes,
    }),
    ...(r2 && { photos: total(Object.values(r2.bytes)), classA: r2.classA, classB: r2.classB }),
  }
}

/**
 * Above 80% of a limit opens an alert, below 75% closes it, and one period has one alert. The
 * limits belong to the account, so the alert counts every app together.
 */
async function judgeQuotas(db: Db, now: Date, use: CloudflareUse) {
  const { alerts } = schema
  for (const [metric, used] of Object.entries(accountUse(use))) {
    const { limit, name } = LIMITS[metric as QuotaKey]
    const key = `quota:${metric}`
    const share = used / limit
    if (share < 0.75) await resolve(db, now, key)
    if (share <= 0.8) continue
    const [already] = await db
      .select({ id: alerts.id })
      .from(alerts)
      .where(
        and(
          eq(alerts.key, key),
          or(isNull(alerts.closedAt), gte(alerts.openedAt, monthStart(now))),
        ),
      )
      .limit(1)
    if (already) continue
    await raise(db, now, {
      key,
      kind: 'quota',
      app: null,
      title: `${name} terpakai ${Math.round(share * 100)}%`,
      detail: `${used.toLocaleString('id-ID')} dari ${limit.toLocaleString('id-ID')} paket.`,
    })
  }
}

/** `undefined` without a key, `false` when a product could not be read. */
export async function syncCloudflare(env: Env, now: Date): Promise<boolean | undefined> {
  if (!env.CLOUDFLARE_ANALYTICS_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) return undefined
  const at = now.toISOString()
  const use = { ...((await readSetting(env, 'cloudflare')) as CloudflareUse | undefined) }
  let ok = true
  const read = async <K extends 'workers' | 'd1' | 'kv' | 'r2'>(
    part: K,
    from: (env: Env, now: Date, at: string) => Promise<CloudflareUse[K]>,
  ) => {
    try {
      use[part] = await from(env, now, at)
      return true
    } catch (error) {
      ok = false
      console.error(
        JSON.stringify({ message: 'cloudflare_failed', part, error: (error as Error).name }),
      )
      return false
    }
  }
  const [workers] = await Promise.all([
    read('workers', readWorkers),
    read('d1', readD1),
    read('kv', readKv),
    read('r2', readR2),
  ])
  const db = createDb(env.DB)
  // An hour that was not read says nothing about the errors now.
  if (workers) await judgeErrors(db, now, use)
  await judgeQuotas(db, now, use)
  await writeSetting(env, 'cloudflare', use)
  return ok
}

/** The parts of `satu-app` that come from here; an app without resources has none. */
export function appUse(use: CloudflareUse | undefined, app: string) {
  const own = APP_RESOURCES[app as keyof typeof APP_RESOURCES]
  if (!use || !own) return { serverErrorRate: null, quotas: [] }
  const { workers, r2, d1 } = use
  const sumOf = (names: readonly string[], values: Record<string, number>) =>
    total(names.map((name) => values[name] ?? 0))
  const column = (traffic: Record<string, Traffic>, key: keyof Traffic) =>
    total(own.workers.map((script) => traffic[script]?.[key] ?? 0))
  const lastDay = workers && column(workers.day, 'requests')
  const quota = (key: 'requests' | 'photos' | 'database', limit: QuotaKey, used: number) => ({
    key,
    used,
    limit: LIMITS[limit].limit,
  })
  return {
    serverErrorRate: lastDay ? column(workers.day, 'errors') / lastDay : null,
    quotas: [
      ...(workers ? [quota('requests', 'requests', column(workers.month, 'requests'))] : []),
      ...(r2 ? [quota('photos', 'photos', sumOf(own.buckets, r2.bytes))] : []),
      ...(d1 ? [quota('database', 'database', sumOf(own.databases, d1.bytes))] : []),
    ],
  }
}
