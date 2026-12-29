import { OpenAPIHono } from '@hono/zod-openapi'
import { authRoutes } from './auth/routes'
import { notFound } from './not-found'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono<{ Bindings: Env }>().basePath('/api')

api.notFound(notFound)
api.route('/auth', authRoutes)
