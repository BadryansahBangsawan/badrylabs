import { env, waitUntil } from 'cloudflare:workers'
import handler from '@tanstack/react-start/server-entry'
import { withEdgeCache } from './server/edge'
import { withHealth } from './server/health'
import { withErrorShape } from './server/not-found'
import { withSeo } from './server/seo'
import { withVisits } from './server/visits'

const render = withSeo((request) => handler.fetch(request), env.SNAPSHOT)

// `vite dev` renders every time, or an edited component would not show.
const pages = import.meta.env.DEV
  ? render
  : withEdgeCache(render, {
      kv: env.SNAPSHOT,
      cache: (caches as unknown as { default: Cache }).default,
      commit: __APP_COMMIT__,
      keep: waitUntil,
    })

const counted = withVisits(pages, { hq: env.HQ, keep: waitUntil })

export default { fetch: withHealth(withErrorShape(counted)) }
