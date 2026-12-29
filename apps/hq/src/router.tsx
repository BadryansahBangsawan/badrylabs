import { watchVersion } from '@badrylabs/ui/version'
import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createRouter({ routeTree, scrollRestoration: true })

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
