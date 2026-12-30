type Fetch = (request: Request) => Response | Promise<Response>

/** Answers `GET /health` with the build stamp and hands everything else to the app. */
export function withHealth(app: Fetch) {
  return async (request: Request): Promise<Response> => {
    if (new URL(request.url).pathname !== '/health') return app(request)
    return Response.json(
      { version: __APP_VERSION__, commit: __APP_COMMIT__ },
      { headers: { 'cache-control': 'no-store' } },
    )
  }
}
