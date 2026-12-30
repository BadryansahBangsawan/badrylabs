import type { ApiError } from '@badrylabs/contract'

type Fetch = (request: Request) => Response | Promise<Response>

export const notFound = () =>
  Response.json(
    { error: { code: 'not_found', message: 'Alamat ini tidak ada.' } } satisfies ApiError,
    { status: 404 },
  )

/**
 * Browsers get the app's 404 page; everything else asking for a route that does not exist
 * gets the error shape of the API.
 */
export function withErrorShape(app: Fetch) {
  return async (request: Request): Promise<Response> => {
    const response = await app(request)
    if (response.status !== 404) return response
    if (response.headers.get('content-type')?.includes('application/json')) return response
    if (request.headers.get('accept')?.includes('text/html')) return response
    return notFound()
  }
}
