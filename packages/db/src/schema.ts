/**
 * Tables of `docs/architecture.md`. Moments are UTC milliseconds; `day` columns are WIB calendar
 * days as `YYYY-MM-DD`. Change a live table by expanding first and contracting in a later release.
 */
import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { session } from './auth-schema'

export * from './auth-schema'

const time = (name: string) => integer(name, { mode: 'timestamp_ms' })
const flag = (name: string) => integer(name, { mode: 'boolean' })
const json = (name: string) => text(name, { mode: 'json' }).$type<unknown>()

export const apps = sqliteTable(
  'apps',
  {
    slug: text('slug').primaryKey(),
    sortOrder: integer('sort_order').notNull(),
    visibility: text('visibility', { enum: ['shown', 'soon', 'building', 'hidden'] }).notNull(),
    titleId: text('title_id').notNull(),
    titleEn: text('title_en').notNull(),
    buttonId: text('button_id').notNull(),
    buttonEn: text('button_en').notNull(),
    link: text('link'),
    /** Name of the service binding that reaches the app's operations API. */
    opsBinding: text('ops_binding'),
    updatedAt: time('updated_at').notNull(),
  },
  (t) => [index('apps_sort_order').on(t.sortOrder)],
)

export const siteVersions = sqliteTable(
  'site_versions',
  {
    version: integer('version').primaryKey({ autoIncrement: true }),
    snapshot: json('snapshot').notNull(),
    publishedAt: time('published_at').notNull(),
  },
  (t) => [index('site_versions_published_at').on(t.publishedAt)],
)

export const stories = sqliteTable(
  'stories',
  {
    id: text('id').primaryKey(),
    text: text('text').notNull(),
    name: text('name').notNull(),
    contact: text('contact').notNull(),
    locale: text('locale', { enum: ['id', 'en'] }).notNull(),
    state: text('state', { enum: ['new', 'read', 'answered', 'archived'] })
      .notNull()
      .default('new'),
    idempotencyKey: text('idempotency_key').notNull(),
    /** Tells a repeated request from a reused key with another body. */
    requestHash: text('request_hash').notNull(),
    createdAt: time('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('stories_idempotency_key').on(t.idempotencyKey),
    index('stories_state_created_at').on(t.state, t.createdAt),
    index('stories_created_at').on(t.createdAt),
  ],
)

export const siteVisitsDaily = sqliteTable(
  'site_visits_daily',
  {
    day: text('day').notNull(),
    path: text('path').notNull(),
    /** The app whose link was clicked, empty for page views. */
    app: text('app').notNull().default(''),
    visitors: integer('visitors').notNull().default(0),
    clicks: integer('clicks').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.path, t.app] })],
)

/** Salted hashes of today's visitors, emptied every night. */
export const visitSeen = sqliteTable(
  'visit_seen',
  {
    day: text('day').notNull(),
    path: text('path').notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.path, t.hash] })],
)

export const healthChecks = sqliteTable(
  'health_checks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    app: text('app').notNull(),
    checkedAt: time('checked_at').notNull(),
    ok: flag('ok').notNull(),
    statusCode: integer('status_code'),
    responseMs: integer('response_ms'),
    version: text('version'),
    error: text('error'),
  },
  (t) => [
    index('health_checks_app_checked_at').on(t.app, t.checkedAt),
    index('health_checks_checked_at').on(t.checkedAt),
  ],
)

export const dailyMetrics = sqliteTable(
  'daily_metrics',
  {
    app: text('app').notNull(),
    day: text('day').notNull(),
    metric: text('metric').notNull(),
    value: real('value').notNull(),
  },
  (t) => [primaryKey({ columns: [t.app, t.day, t.metric] }), index('daily_metrics_day').on(t.day)],
)

export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    app: text('app'),
    at: time('at').notNull(),
    detail: json('detail'),
    /** Set for facts that are read again and again, such as a GitHub release. */
    dedupKey: text('dedup_key'),
  },
  (t) => [
    index('events_at').on(t.at),
    index('events_app_at').on(t.app, t.at),
    uniqueIndex('events_dedup_key').on(t.dedupKey),
  ],
)

/**
 * An alert row is its own outbox: a message is due while a channel's `sent` time is empty.
 * `sent` and `closedSent` are Telegram's marks, the `push` pair is the Android app's.
 */
export const alerts = sqliteTable(
  'alerts',
  {
    id: text('id').primaryKey(),
    key: text('key').notNull(),
    kind: text('kind').notNull(),
    app: text('app'),
    title: text('title').notNull(),
    detail: text('detail').notNull(),
    openedAt: time('opened_at').notNull(),
    closedAt: time('closed_at'),
    sentAt: time('sent_at'),
    closedSentAt: time('closed_sent_at'),
    pushSentAt: time('push_sent_at'),
    pushClosedSentAt: time('push_closed_sent_at'),
    /** `opened:<device>` and `closed:<device>`: the phones that have that message already. */
    pushReached: json('push_reached'),
    /** When Telegram really took the opening message; a skipped one has a mark but no time here. */
    alertedAt: time('alerted_at'),
  },
  (t) => [
    uniqueIndex('alerts_open_key').on(t.key).where(sql`closed_at is null`),
    index('alerts_opened_at').on(t.openedAt),
    index('alerts_closed_at').on(t.closedAt),
  ],
)

export const devices = sqliteTable(
  'devices',
  {
    id: text('id').primaryKey(),
    fcmToken: text('fcm_token').notNull(),
    name: text('name'),
    appVersion: text('app_version').notNull(),
    /** Ending the session removes the push token with it. */
    sessionId: text('session_id')
      .notNull()
      .references(() => session.id, { onDelete: 'cascade' }),
    createdAt: time('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('devices_fcm_token').on(t.fcmToken),
    index('devices_session_id').on(t.sessionId),
  ],
)

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    at: time('at').notNull(),
    actor: text('actor', { enum: ['owner', 'system'] }).notNull(),
    action: text('action').notNull(),
    app: text('app'),
    target: text('target'),
    result: text('result', { enum: ['pending', 'ok', 'failed'] }).notNull(),
    detail: json('detail'),
    idempotencyKey: text('idempotency_key'),
  },
  (t) => [
    uniqueIndex('audit_log_idempotency_key').on(t.idempotencyKey),
    index('audit_log_at').on(t.at),
    index('audit_log_app_at').on(t.app, t.at),
    index('audit_log_actor_at').on(t.actor, t.at),
  ],
)

/**
 * Errors of both apps, one row per error and version; see `apps/hq/src/server/errors`. `key` is a
 * hash of what makes two reports the same one.
 */
export const appErrors = sqliteTable(
  'app_errors',
  {
    key: text('key').primaryKey(),
    app: text('app', { enum: ['web', 'hq'] }).notNull(),
    side: text('side', { enum: ['browser', 'server', 'app'] }).notNull(),
    message: text('message').notNull(),
    script: text('script').notNull(),
    line: integer('line').notNull(),
    path: text('path').notNull(),
    version: text('version').notNull(),
    count: integer('count').notNull(),
    firstAt: time('first_at').notNull(),
    lastAt: time('last_at').notNull(),
  },
  (t) => [index('app_errors_first_at').on(t.firstAt), index('app_errors_last_at').on(t.lastAt)],
)

/**
 * Reviews from Play, which only hands out those of the last week. The writer's name is never
 * stored; `at` is when the review was last written, and it is removed 12 months later.
 */
export const playReviews = sqliteTable(
  'play_reviews',
  {
    app: text('app').notNull(),
    reviewId: text('review_id').notNull(),
    stars: integer('stars').notNull(),
    text: text('text').notNull(),
    version: text('version').notNull(),
    at: time('at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.app, t.reviewId] }),
    index('play_reviews_app_at').on(t.app, t.at),
    index('play_reviews_at').on(t.at),
  ],
)

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: json('value').notNull(),
  updatedAt: time('updated_at').notNull(),
})

/** Requests per caller and time window. `key` holds a salted hash, never an address. */
export const rateLimits = sqliteTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    window: integer('window').notNull(),
    count: integer('count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.window] })],
)
