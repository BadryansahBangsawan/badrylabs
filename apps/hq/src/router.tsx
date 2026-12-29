import { watchVersion } from '@badrylabs/ui/version'
import { QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { ApiFailure } from './data/answer'
import { routeTree } from './routeTree.gen'
import { NONCE_HEADER } from './server/security'

/** Asking again helps against a hiccup, not against "sign in first" or "slow down". */
const worthRetrying = (failures: number, error: Error) =>
  failures < 1 && !(error instanceof ApiFailure && error.status < 500)

/** The nonce this answer allows; the browser has no use for it. */
const scriptNonce = createIsomorphicFn()
  .server(() => getRequestHeader(NONCE_HEADER))
  .client(() => undefined)

export function getRouter() {
  // One per request on the server, so no visitor ever sees the cache of another.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: typeof window === 'undefined' ? false : worthRetrying, retryDelay: 1000 },
    },
  })

  const router = createRouter({
    routeTree,
    context: { queryClient },
    ssr: { nonce: scriptNonce() },
    scrollRestoration: true,
    defaultPreload: 'intent',
    // Query decides what is fresh.
    defaultPreloadStaleTime: 0,
  })
  setupRouterSsrQueryIntegration({ router, queryClient })

  if (typeof window !== 'undefined') {
    watchVersion({
      running: { version: __APP_VERSION__, commit: __APP_COMMIT__ },
      onNavigate: (listener) =>
        router.subscribe('onBeforeNavigate', (event) => {
          if (event.pathChanged) listener(event.toLocation.href)
        }),
      reload: (href) => window.location.assign(href),
    })
  }

  return router
}
