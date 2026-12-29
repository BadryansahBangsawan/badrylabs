/** Calls into hq over the service binding. The host name is never resolved. */
export async function sendStory(hq: Fetcher, request: Request): Promise<Response> {
  const headers = new Headers({ 'content-type': 'application/json' })
  const key = request.headers.get('idempotency-key')
  if (key) headers.set('idempotency-key', key)
  return hq.fetch('https://hq/api/public/stories', {
    method: 'POST',
    headers,
    body: await request.text(),
  })
}
