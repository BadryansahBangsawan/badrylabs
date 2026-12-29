import handler from '@tanstack/react-start/server-entry'
import { withHealth } from './server/health'
import { withErrorShape } from './server/not-found'

export { SiteEntrypoint } from './server/site-entrypoint'

export default { fetch: withHealth(withErrorShape((request) => handler.fetch(request))) }
