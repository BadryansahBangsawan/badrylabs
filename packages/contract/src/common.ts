import { z } from 'zod'

/** Every schema registered here becomes a component of `openapi.json`, which Android generates from. */
export const registry = z.registry<{ id: string }>()

export function named<T extends z.ZodType>(id: string, schema: T): T {
  registry.add(schema, { id })
  return schema
}

export const AppSlug = named(
  'AppSlug',
  z.enum(['catatkerja', 'catatsaldo', 'catatberkas', 'pairdraw', 'awet']),
)
export type AppSlug = z.infer<typeof AppSlug>

/** Apps with accounts, the only ones that answer `/api/ops/v1`. */
export const OpsAppSlug = named('OpsAppSlug', z.enum(['catatkerja', 'catatsaldo']))
export type OpsAppSlug = z.infer<typeof OpsAppSlug>

export const count = z.int().min(0)
/** A share between 0 and 1: 0.004 is shown as 0,4%. */
export const ratio = z.number().min(0).max(1)
/** A moment in UTC. */
export const instant = z.iso.datetime()
/** A calendar day, counted in WIB. */
export const day = z.iso.date()

export const page = z.coerce.number().int().min(1).default(1)
export const pageSize = z.coerce.number().int().min(1).max(100).default(20)

export const ErrorCode = named(
  'ErrorCode',
  z.enum([
    'invalid_request',
    'unauthorized',
    'forbidden',
    'totp_required',
    'bot_check_failed',
    'not_found',
    'conflict',
    'upgrade_required',
    'rate_limited',
    'app_unavailable',
    'internal',
  ]),
)
export type ErrorCode = z.infer<typeof ErrorCode>

/** The one error shape of every endpoint. `message` is plain Indonesian. */
export const ApiError = named(
  'ApiError',
  z.object({
    error: z.object({
      code: ErrorCode,
      message: z.string().min(1),
      field: z.string().optional(),
    }),
  }),
)
export type ApiError = z.infer<typeof ApiError>

export const Ok = named('Ok', z.object({ ok: z.literal(true) }))
export type Ok = z.infer<typeof Ok>
