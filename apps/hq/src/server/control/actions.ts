/**
 * One action of the owner on an app, done once. Its audit row is also the claim on its
 * `Idempotency-Key`: written before anything happens, `pending` for as long as the outcome is not
 * known, then `ok` or `failed`.
 */
import {
  ActionRequest,
  ApiError,
  type ErrorCode,
  OpsAction,
  OpsActionResult,
} from '@badrylabs/contract'
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, eq, sql } from 'drizzle-orm'
import type { Context } from 'hono'
import { freshTotp } from '../auth/fresh-totp'
import type { OwnerEnv } from '../auth/guard'
import { fail } from '../fail'
import { sha256 } from '../http'
import { type Answer, callOps } from '../monitor/ops'
import type { Target } from '../monitor/targets'
import { invalid } from '../routes/reply'
import { isRealName } from './name'
import { LIMITS } from './read'

const { auditLog: audit } = schema

/** The server decides which actions need the typed name, never the caller. */
const DESTRUCTIVE: ReadonlySet<OpsAction['action']> = new Set([
  'organization.freeze',
  'organization.delete',
  'account.disable',
  'account.delete',
])

/** Answers of an app that say it did not do it. Anything else without a result is unknown. */
const REFUSALS = [400, 401, 403, 404, 409, 422, 429]

/** Whether the app looked at this very request, so that its answer also speaks for earlier sends. */
function judged({ status, body }: Answer): boolean {
  if (status === 404) return ApiError.safeParse(body).data?.error.code === 'not_found'
  return status === 400 || status === 409 || status === 422
}

/** A check of name and code that takes longer than this died on the way. */
const CHECK_MS = 30_000
const POLL_MS = 100

interface Refusal {
  status: number
  code: ErrorCode
  field?: string
}

/** `detail` of the audit row. No name, address or text of an announcement beyond its title. */
interface Detail {
  hash: string
  /** `checking` name and code, `sent` to the app, `unknown` without an answer, `done`. */
  phase: 'checking' | 'sent' | 'unknown' | 'done'
  /** Who works on the row now, and since when. */
  attempt: string
  since: number
  /** When a code last allowed it. */
  allowedAt?: number
  /** It left for the app at least once, so it may have been done. */
  sent?: boolean
  title?: string
  recipients?: number | null
  refusal?: Refusal
}

type Row = typeof audit.$inferSelect

const conflict = (message: string) => fail(409, 'conflict', message)

function refusalAnswer({ status, code, field }: Refusal, app: string) {
  const messages: Partial<Record<ErrorCode, string>> = {
    invalid_request: `${app} tidak bisa menjalankan ini.`,
    not_found: 'Yang dituju sudah tidak ada.',
    conflict: `${app} menolak: keadaannya sudah berbeda.`,
    rate_limited: `${app} sedang membatasi permintaan. Coba lagi nanti.`,
  }
  return fail(status, code, messages[code] ?? `${app} menolak permintaan dari hq.`, field)
}

/** What a refusing answer of an app becomes. Its message is not kept: it can name a person. */
function refusalOf({ status, body }: Answer): Refusal {
  const error = ApiError.safeParse(body).data?.error
  const field = error?.field && /^[\w.]{1,40}$/.test(error.field) ? error.field : undefined
  if (status === 400 || status === 422) return { status: 422, code: 'invalid_request', field }
  if (status === 404 && error?.code === 'not_found') return { status: 404, code: 'not_found' }
  if (status === 409) return { status: 409, code: 'conflict' }
  if (status === 429) return { status: 429, code: 'rate_limited' }
  return { status: 403, code: 'forbidden' }
}

const byKey = (key: string) => eq(audit.idempotencyKey, key)
/** Only the one who works on a row moves it on. */
const held = (key: string, attempt: string) =>
  and(
    byKey(key),
    eq(audit.result, 'pending'),
    sql`json_extract(${audit.detail}, '$.attempt') = ${attempt}`,
  )

async function save(db: Db, key: string, detail: Detail, result: Row['result']) {
  // The row gets its moment when it is first sent; until then the history leaves it out.
  const at =
    detail.phase === 'checking'
      ? undefined
      : sql`case when ${audit.at} = 0 then ${Date.now()} else ${audit.at} end`
  const rows = await db
    .update(audit)
    .set({ detail, result, ...(at && { at }) })
    .where(held(key, detail.attempt))
    .returning({ id: audit.id })
  return rows.length > 0
}

/** The request holds a claim: check what is still to check, send, and write down the outcome. */
async function carryOut(
  c: Context<OwnerEnv>,
  db: Db,
  target: Target,
  key: string,
  request: ActionRequest,
  detail: Detail,
): Promise<Response> {
  const { action } = request
  /** Nothing was sent by this attempt. A row that was never allowed leaves no trace. */
  const giveUp = async (answer: Response) => {
    if (detail.allowedAt) await save(db, key, { ...detail, phase: 'unknown' }, 'pending')
    else await db.delete(audit).where(held(key, detail.attempt))
    return answer
  }

  if (!detail.allowedAt || Date.now() - detail.allowedAt >= LIMITS.resendMs) {
    // The name first, so a typo does not use up the code. Once allowed, the target may be gone
    // already, and the same key and body mean the same target.
    if (
      !detail.allowedAt &&
      action.action !== 'announcement.send' &&
      DESTRUCTIVE.has(action.action)
    ) {
      const right = await isRealName(target, action, request.confirmName ?? '')
      if (right === null) {
        return giveUp(fail(503, 'app_unavailable', `${target.name} belum bisa dihubungi.`))
      }
      if (!right) {
        return giveUp(fail(400, 'invalid_request', 'Nama yang diketik tidak sama.', 'confirmName'))
      }
    }
    const refused = await freshTotp(c, request.totp)
    if (refused) return giveUp(refused)
    detail.allowedAt = Date.now()
  }

  const sentBefore = detail.sent
  Object.assign(detail, { phase: 'sent', since: Date.now(), sent: true })
  if (!(await save(db, key, detail, 'pending'))) return conflict('Permintaan ini masih diproses.')

  const headers = { 'content-type': 'application/json', 'idempotency-key': key }
  const init = { method: 'POST', headers, body: JSON.stringify(action) }
  const answer = await callOps(target, 'actions', init, LIMITS.actionMs)

  const done = answer.error ? undefined : OpsActionResult.safeParse(answer.body).data
  if (done) {
    await save(db, key, { ...detail, phase: 'done', recipients: done.recipients }, 'ok')
    return c.json(done)
  }
  // A repeat turned away at the door says nothing about what the first send did.
  const refuses = answer.status !== null && REFUSALS.includes(answer.status)
  if (refuses && (!sentBefore || judged(answer))) {
    const refusal = refusalOf(answer)
    await save(db, key, { ...detail, phase: 'done', refusal }, 'failed')
    return refusalAnswer(refusal, target.name)
  }
  await save(db, key, { ...detail, phase: 'unknown' }, 'pending')
  return fail(
    503,
    'app_unavailable',
    `${target.name} tidak menjawab, jadi hasilnya belum diketahui. Aman untuk dicoba lagi.`,
  )
}

/**
 * Claims the key, or answers from what is already known about it. While another request works
 * on the key, this one waits for its outcome.
 */
async function once(
  c: Context<OwnerEnv>,
  target: Target,
  key: string,
  request: ActionRequest,
): Promise<Response> {
  const db = createDb(c.env.DB)
  const { action } = request
  const hash = await sha256(JSON.stringify([target.slug, action]))
  const attempt = crypto.randomUUID()
  const deadline = Date.now() + LIMITS.actionMs + CHECK_MS
  let seen = false

  while (Date.now() < deadline) {
    const [row] = await db.select().from(audit).where(byKey(key))
    if (!row) {
      // It was there and left no trace: the other request was refused before anything was sent.
      if (seen) return conflict('Permintaan yang sama ditolak. Periksa isiannya lalu coba lagi.')
      const detail: Detail = { hash, phase: 'checking', attempt, since: Date.now() }
      if (action.action === 'announcement.send') detail.title = action.title
      const claimed = await db
        .insert(audit)
        .values({
          id: crypto.randomUUID(),
          at: new Date(0),
          actor: 'owner',
          action: action.action,
          app: target.slug,
          target:
            'organizationId' in action
              ? action.organizationId
              : 'accountId' in action
                ? action.accountId
                : null,
          result: 'pending',
          detail,
          idempotencyKey: key,
        })
        .onConflictDoNothing()
        .returning({ id: audit.id })
      if (claimed.length > 0) return carryOut(c, db, target, key, request, detail)
      continue
    }
    seen = true
    const detail = row.detail as Detail
    if (detail.hash !== hash) return conflict('Kunci ini sudah dipakai untuk permintaan lain.')
    if (row.result === 'ok') {
      return c.json({ ok: true, recipients: detail.recipients ?? null } satisfies OpsActionResult)
    }
    if (row.result === 'failed' && detail.refusal) {
      return refusalAnswer(detail.refusal, target.name)
    }

    const patience = detail.phase === 'sent' ? LIMITS.actionMs + 5000 : CHECK_MS
    if (detail.phase === 'unknown' || Date.now() - detail.since > patience) {
      const mine: Detail = { ...detail, phase: 'checking', attempt, since: Date.now() }
      const taken = await db
        .update(audit)
        .set({ detail: mine })
        .where(held(key, detail.attempt))
        .returning({ id: audit.id })
      if (taken.length > 0) return carryOut(c, db, target, key, request, mine)
      continue
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
  return conflict('Permintaan ini masih diproses. Coba lagi sebentar.')
}

const known: ReadonlySet<string> = new Set(OpsAction.options.map((o) => o.shape.action.value))

export async function runAction(c: Context<OwnerEnv>, target: Target): Promise<Response> {
  const key = c.req.header('idempotency-key') ?? ''
  if (key.length < 8 || key.length > 100) {
    return fail(400, 'invalid_request', 'Permintaan ini tidak punya kunci.', 'Idempotency-Key')
  }
  const body = await c.req.json().catch(() => null)
  const request = ActionRequest.safeParse(body)
  const named = (body as { action?: { action?: unknown } } | null)?.action?.action
  const unknown = typeof named === 'string' && !known.has(named)
  // CatatSaldo has no businesses.
  const impossible =
    target.slug === 'catatsaldo' && typeof named === 'string' && named.startsWith('organization.')
  if (unknown || impossible) {
    return fail(422, 'invalid_request', `${target.name} tidak punya tindakan itu.`, 'action')
  }
  if (!request.success) return invalid(c, request.error)
  return once(c, target, key, request.data)
}
