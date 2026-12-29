import handler from '@tanstack/react-start/server-entry'
import { withBuildHeader } from './server/build-header'
import { withHealth } from './server/health'
import { withRequestLog } from './server/log'
import { type AlertMessage, consumeAlerts } from './server/monitor/deliver'
import { runTick } from './server/monitor/jobs'
import { withErrorShape } from './server/not-found'

export { SiteEntrypoint } from './server/site-entrypoint'

export default {
  fetch: withBuildHeader(
    withRequestLog(withHealth(withErrorShape((request) => handler.fetch(request)))),
  ),
  scheduled: (controller: ScheduledController, env: Env) =>
    runTick(env, new Date(controller.scheduledTime)),
  queue: (batch: MessageBatch<unknown>, env: Env) =>
    consumeAlerts(batch as MessageBatch<AlertMessage>, env),
} satisfies ExportedHandler<Env>
