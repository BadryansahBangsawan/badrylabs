import { OpenAPIHono } from '@hono/zod-openapi'
import { notFound } from './not-found'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono().basePath('/api')

api.notFound(notFound)
