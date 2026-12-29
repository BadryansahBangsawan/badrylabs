import { OpenAPIHono } from '@hono/zod-openapi'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono().basePath('/api')

api.notFound((c) => c.json({ error: { code: 'not_found', message: 'Alamat ini tidak ada.' } }, 404))
