import { env, waitUntil } from 'cloudflare:workers'
import handler from '@tanstack/react-start/server-entry'
import { withEdgeCache } from './server/edge'
import { withHealth } from './server/health'
import { withErrorShape } from './server/not-found'

const render = (request: Request) => handler.fetch(request)

// `vite dev` renders every time, or an edited component would not show.
const pages = import.meta.env.DEV
  ? render
  : withEdgeCache(render, {
      kv: env.SNAPSHOT,
      cache: (caches as unknown as { default: Cache }).default,
      commit: __APP_COMMIT__,
      keep: waitUntil,
    })

export default { fetch: withHealth(withErrorShape(pages)) }
