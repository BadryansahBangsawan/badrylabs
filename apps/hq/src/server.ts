import handler from '@tanstack/react-start/server-entry'
import { withHealth } from './server/health'
import { runSiteJobs } from './server/jobs'
import { withErrorShape } from './server/not-found'

export { SiteEntrypoint } from './server/site-entrypoint'

export default {
  fetch: withHealth(withErrorShape((request) => handler.fetch(request))),
  scheduled: (controller, env, ctx) => ctx.waitUntil(runSiteJobs(controller.cron, env)),
} satisfies ExportedHandler<Env>
