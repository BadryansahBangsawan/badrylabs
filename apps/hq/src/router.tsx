import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { ApiFailure } from './data/answer'
import { watchNewVersion } from './lib/new-version'
import { reportError } from './lib/report-errors'
import { leaveForSignIn } from './lib/way-back'
import { routeTree } from './routeTree.gen'
import { NONCE_HEADER } from './server/security'

/** Asking again helps against a hiccup, not against "sign in first" or "slow down". */
const worthRetrying = (failures: number, error: Error) =>
  failures < 1 && !(error instanceof ApiFailure && error.status < 500)

/** The nonce this answer allows; the browser has no use for it. */
const scriptNonce = createIsomorphicFn()
  .server(() => getRequestHeader(NONCE_HEADER))
  .client(() => undefined)

function whenSignedOut(error: Error) {
  if (typeof window === 'undefined') return
  if (error instanceof ApiFailure && error.status === 401) leaveForSignIn()
}

export function getRouter() {
  // One per request on the server, so no visitor ever sees the cache of another.
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: whenSignedOut }),
    mutationCache: new MutationCache({ onError: whenSignedOut }),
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
    // A screen's error boundary catches what `window` would otherwise hear.
    defaultOnCatch: (error) => reportError?.(error),
    // Query decides what is fresh.
    defaultPreloadStaleTime: 0,
  })
  setupRouterSsrQueryIntegration({ router, queryClient })

  watchNewVersion(router, queryClient)

  return router
}
