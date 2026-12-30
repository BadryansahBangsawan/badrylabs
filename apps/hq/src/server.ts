import handler from '@tanstack/react-start/server-entry'
import { withBuildHeader } from './server/build-header'
import { withHealth } from './server/health'
import { withRequestLog } from './server/log'
import { type AlertMessage, consumeAlerts } from './server/monitor/deliver'
import { runTick } from './server/monitor/jobs'
import { withErrorShape } from './server/not-found'
import { withSecurityHeaders } from './server/security'

export { SiteEntrypoint } from './server/site-entrypoint'

function answers() {
  const app = withBuildHeader(
    withRequestLog(withHealth(withErrorShape((request) => handler.fetch(request)))),
  )
  // `vite dev` adds inline scripts of its own, which the policy would refuse.
  return import.meta.env.DEV ? app : withSecurityHeaders(app)
}

export default {
  fetch: answers(),
  scheduled: (controller: ScheduledController, env: Env) =>
    runTick(env, new Date(controller.scheduledTime)),
  queue: (batch: MessageBatch<unknown>, env: Env) =>
    consumeAlerts(batch as MessageBatch<AlertMessage>, env),
} satisfies ExportedHandler<Env>
