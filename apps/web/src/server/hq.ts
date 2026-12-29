import { type ApiError, type PublicStory, PublicStoryReceipt } from '@badrylabs/contract'

/** The visitor, as hq needs them for the rate limit. hq keeps only a salted hash. */
export function visitorHeaders(request: Request): Record<string, string> {
  return {
    'x-client-ip': request.headers.get('cf-connecting-ip') ?? '',
    'x-client-agent': request.headers.get('user-agent') ?? '',
  }
}

/** Calls into hq over the service binding. The host name is never resolved. */
export async function sendStory(
  hq: Fetcher,
  request: Request,
  story: PublicStory,
  key: string,
): Promise<PublicStoryReceipt | ApiError> {
  try {
    const response = await hq.fetch('https://hq/api/public/stories', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': key,
        ...visitorHeaders(request),
      },
      body: JSON.stringify(story),
      signal: AbortSignal.timeout(10_000),
    })
    const body = await response.json()
    return response.ok ? PublicStoryReceipt.parse(body) : (body as ApiError)
  } catch {
    return { error: { code: 'app_unavailable', message: 'Cerita belum bisa dikirim.' } }
  }
}
