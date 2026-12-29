import { env, waitUntil } from 'cloudflare:workers'
import { createStartHandler } from '@tanstack/react-start/server'
import { withEdgeCache } from './server/edge'
import { withHealth } from './server/health'
import { withErrorShape } from './server/not-found'
import { renderDocument } from './server/render'
import { withSeo } from './server/seo'
import { withVisits } from './server/visits'

const app = createStartHandler(renderDocument)
const render = withSeo((request) => app(request), env.SNAPSHOT)

// `vite dev` and the build of the browser tests render every time: the cache only notices a new
// commit, so an edited component would not show.
const pages =
  import.meta.env.DEV || import.meta.env.MODE === 'sample'
    ? render
    : withEdgeCache(render, {
        kv: env.SNAPSHOT,
        cache: (caches as unknown as { default: Cache }).default,
        commit: __APP_COMMIT__,
        keep: waitUntil,
      })

const counted = withVisits(pages, { hq: env.HQ, keep: waitUntil })

export default { fetch: withHealth(withErrorShape(counted)) }
