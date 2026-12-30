import { env, waitUntil } from 'cloudflare:workers'
import { createStartHandler } from '@tanstack/react-start/server'
import { withDownloads } from './server/download'
import { withEdgeCache } from './server/edge'
import { withErrors } from './server/errors'
import { withHealth } from './server/health'
import { withErrorShape } from './server/not-found'
import { renderDocument } from './server/render'
import { withSecurityHeaders } from './server/security'
import { withSeo } from './server/seo'
import { withVisits } from './server/visits'
import { withoutWww } from './server/www'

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
        // The form carries the site key, so another key is another page.
        build: `${__APP_COMMIT__}-${env.TURNSTILE_SITE_KEY}`,
        keep: waitUntil,
      })

const counted = withVisits(pages, { hq: env.HQ, keep: waitUntil })

const answers = withErrors(withoutWww(withHealth(withDownloads(withErrorShape(counted)))), {
  hq: env.HQ,
  keep: waitUntil,
})

// `vite dev` adds inline scripts of its own, which the policy would refuse.
export default { fetch: import.meta.env.DEV ? answers : withSecurityHeaders(answers) }
