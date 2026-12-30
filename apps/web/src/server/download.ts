/**
 * `/unduh/pairdraw/<system>` leads straight to the installer of the newest release. The names of the
 * files hold the version, and GitHub's own page lists over thirty of them.
 */
type Fetch = (request: Request) => Response | Promise<Response>

const REPO = 'https://github.com/BadryansahBangsawan/pairdraw'

const FILES: Record<string, (version: string) => string> = {
  mac: (version) => `Pairdraw_${version}_aarch64.dmg`,
  'mac-intel': (version) => `Pairdraw_${version}_x64.dmg`,
  windows: (version) => `Pairdraw_${version}_x64-setup.exe`,
  linux: (version) => `Pairdraw_${version}_amd64.AppImage`,
}

/** `v0.22.5`, read from where GitHub's address of the newest release leads; kept ten minutes. */
async function newestTag(): Promise<string | undefined> {
  const response = await fetch(`${REPO}/releases/latest`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(3000),
    cf: { cacheEverything: true, cacheTtlByStatus: { '300-399': 600 } },
  })
  return /\/tag\/(v\d+\.\d+\.\d+)$/.exec(response.headers.get('location') ?? '')?.[1]
}

export function withDownloads(app: Fetch) {
  return async (request: Request): Promise<Response> => {
    const system = /^\/unduh\/pairdraw\/([a-z-]+)$/.exec(new URL(request.url).pathname)?.[1]
    const file = system && Object.hasOwn(FILES, system) ? FILES[system] : undefined
    if (!file || (request.method !== 'GET' && request.method !== 'HEAD')) return app(request)
    const tag = await newestTag().catch(() => undefined)
    // Without an answer the visitor still gets there, by GitHub's own list.
    const location = tag
      ? `${REPO}/releases/download/${tag}/${file(tag.slice(1))}`
      : `${REPO}/releases/latest`
    return new Response(null, {
      status: 302,
      headers: { location, 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
    })
  }
}
