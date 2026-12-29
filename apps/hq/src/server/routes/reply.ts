import type { ApiError, ErrorCode } from '@badrylabs/contract'
import type { Context } from 'hono'
import type { z } from 'zod'

export const fail = (
  c: Context,
  status: 400 | 404 | 409,
  code: ErrorCode,
  message: string,
  field?: string,
) => c.json({ error: { code, message, field } } satisfies ApiError, status)

export const invalid = (c: Context, error: z.ZodError) =>
  fail(c, 400, 'invalid_request', 'Ada isian yang belum pas.', error.issues[0]?.path.join('.'))
