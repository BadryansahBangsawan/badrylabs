type Fetch = (request: Request) => Response | Promise<Response>

/** One address for every page: `www.` leads to the same place without it. */
export function withoutWww(app: Fetch) {
  return (request: Request): Response | Promise<Response> => {
    const url = new URL(request.url)
    if (!url.hostname.startsWith('www.')) return app(request)
    url.hostname = url.hostname.slice('www.'.length)
    return new Response(null, { status: 301, headers: { location: url.href } })
  }
}
