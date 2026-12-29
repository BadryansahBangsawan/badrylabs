import { OpenAPIHono } from '@hono/zod-openapi'
import { notFound } from './not-found'
import { overviewRoutes } from './routes/overview'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono().basePath('/api')

api.notFound(notFound)
api.route('/v1', overviewRoutes)
