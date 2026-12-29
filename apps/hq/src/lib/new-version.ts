/** The open dashboard and newer deploys, see `@badrylabs/ui/version`. Does nothing on the server. */
import { watchVersion } from '@badrylabs/ui/version'
import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'

let watch: ReturnType<typeof watchVersion> | undefined

export function watchNewVersion(router: AnyRouter, queries: QueryClient) {
  if (typeof window === 'undefined') return
  watch = watchVersion({
    running: __APP_COMMIT__,
    onNavigate: (listener) =>
      router.subscribe('onBeforeNavigate', (event) => {
        if (event.pathChanged) listener(event.toLocation.href)
      }),
    reload: (href) => window.location.assign(href),
    writing: () => queries.isMutating() > 0,
    reading: () => queries.isFetching() > 0,
  })
}

/** For every answer of the API in the browser. */
export const readBuild = (response: Response) => watch?.read(response) ?? response
