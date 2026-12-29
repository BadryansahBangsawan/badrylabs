import handler from '@tanstack/react-start/server-entry'
import { withHealth } from './server/health'
import { runTick } from './server/monitor/jobs'
import { withErrorShape } from './server/not-found'

export { SiteEntrypoint } from './server/site-entrypoint'

export default {
  fetch: withHealth(withErrorShape((request) => handler.fetch(request))),
  scheduled: (controller: ScheduledController, env: Env) =>
    runTick(env, new Date(controller.scheduledTime)),
} satisfies ExportedHandler<Env>
