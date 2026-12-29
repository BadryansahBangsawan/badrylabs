import { OpenAPIHono } from '@hono/zod-openapi'
import { notFound } from './not-found'
import { siteRoutes } from './v1/site'
import { storyRoutes } from './v1/stories'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono().basePath('/api')

api.notFound(notFound)

// The session guard of `/api/v1` belongs above these lines, so it runs before every one of them.
api.route('/v1/site', siteRoutes)
api.route('/v1/stories', storyRoutes)
