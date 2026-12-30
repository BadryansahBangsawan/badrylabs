import type { Context } from 'hono'
import type { z } from 'zod'
import { fail } from '../http'

export const invalid = (c: Context, error: z.ZodError) =>
  fail(c, 400, 'invalid_request', 'Ada isian yang belum pas.', error.issues[0]?.path.join('.'))
