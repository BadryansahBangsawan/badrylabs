import type { ApiError, ErrorCode } from '@badrylabs/contract'

/** The one error answer of the API. */
export function fail(
  status: number,
  code: ErrorCode,
  message: string,
  field?: string,
  headers?: HeadersInit,
) {
  return Response.json({ error: { code, message, field } } satisfies ApiError, { status, headers })
}
