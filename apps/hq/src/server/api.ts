import { OpenAPIHono } from '@hono/zod-openapi'
import { notFound } from './not-found'
import { alertRoutes } from './routes/alerts'
import { heartbeatRoutes } from './routes/heartbeat'
import { historyRoutes } from './routes/history'
import { overviewRoutes } from './routes/overview'
import { settingsRoutes } from './routes/settings'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono().basePath('/api')

api.notFound(notFound)
api.route('/v1', overviewRoutes)
api.route('/v1', alertRoutes)
api.route('/v1', settingsRoutes)
api.route('/v1', historyRoutes)
api.route('/', heartbeatRoutes)
