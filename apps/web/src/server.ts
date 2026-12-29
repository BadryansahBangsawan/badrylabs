import { env, waitUntil } from 'cloudflare:workers'
import { createStartHandler } from '@tanstack/react-start/server'
import { withEdgeCache } from './server/edge'
import { withHealth } from './server/health'
import { withErrorShape } from './server/not-found'
import { renderDocument } from './server/render'
import { withSecurityHeaders } from './server/security'
import { withSeo } from './server/seo'
import { withVisits } from './server/visits'

const app = createStartHandler(renderDocument)
const render = withSeo((request) => app(request), env.SNAPSHOT)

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

const answers = withHealth(withErrorShape(counted))

// `vite dev` adds inline scripts of its own, which the policy would refuse.
export default { fetch: import.meta.env.DEV ? answers : withSecurityHeaders(answers) }
