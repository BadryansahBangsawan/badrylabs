import handler from '@tanstack/react-start/server-entry'
import { withHealth } from './server/health'

export default { fetch: withHealth((request) => handler.fetch(request)) }
