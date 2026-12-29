import { OpenAPIHono } from '@hono/zod-openapi'
import { requireOwner } from './auth/guard'
import { authRoutes } from './auth/routes'
import { sessionRoutes } from './auth/sessions'
import { notFound } from './not-found'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono<{ Bindings: Env }>().basePath('/api')

api.notFound(notFound)
api.route('/auth', authRoutes)
// Keep this above every /v1 route: routes added before it would be open.
api.use('/v1/*', requireOwner)
api.route('/v1/sessions', sessionRoutes)
