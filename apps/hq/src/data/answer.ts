import type { ApiError, ErrorCode } from '@badrylabs/contract'

/** An answer of the API that is not the data. `code` is `null` when nothing understandable came. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | null,
    message: string,
    /** The field of the request that was refused. */
    readonly field?: string,
    /** How long the server asks to wait. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'ApiFailure'
  }
}

export async function readAnswer<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null)
  if (response.ok && body !== null) return body as T
  const error = (body as Partial<ApiError> | null)?.error
  throw new ApiFailure(
    response.status,
    error?.code ?? null,
    error?.message ?? response.statusText,
    error?.field,
    Number(response.headers.get('retry-after')) || undefined,
  )
}
