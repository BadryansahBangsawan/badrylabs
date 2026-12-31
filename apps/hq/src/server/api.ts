import { OpenAPIHono } from '@hono/zod-openapi'
import { requireCurrentApp } from './app-version'
import { requireOwner } from './auth/guard'
import { authRoutes } from './auth/routes'
import { securityRoutes } from './auth/security'
import { sessionRoutes } from './auth/sessions'
import { errorRoutes } from './errors/routes'
import { onError } from './log'
import { notFound } from './not-found'
import { alertRoutes } from './routes/alerts'
import { androidRoutes } from './routes/android'
import { appRoutes } from './routes/apps'
import { deviceRoutes } from './routes/devices'
import { heartbeatRoutes } from './routes/heartbeat'
import { historyRoutes } from './routes/history'
import { overviewRoutes } from './routes/overview'
import { settingsRoutes } from './routes/settings'
import { siteRoutes } from './routes/site'
import { storyRoutes } from './routes/stories'

/** Every HTTP route of the dashboard and the Android app hangs off this app. */
export const api = new OpenAPIHono<{ Bindings: Env }>().basePath('/api')

api.notFound(notFound)
api.onError(onError)
// Before the sign-in, so an old app hears that it is old and not that it is signed out.
api.use('/auth/*', requireCurrentApp)
api.use('/v1/*', requireCurrentApp)
api.route('/auth', authRoutes)
// Public: a browser reports before anybody signed in.
api.route('/errors', errorRoutes)
// Public: a phone that is too old or signed out must still get the next version.
api.route('/android', androidRoutes)
// Keep this above every /v1 route: routes added before it would be open.
api.use('/v1/*', requireOwner)
api.route('/v1/apps', appRoutes)
api.route('/v1/sessions', sessionRoutes)
api.route('/v1/devices', deviceRoutes)
api.route('/v1/security', securityRoutes)
api.route('/v1', overviewRoutes)
api.route('/v1', alertRoutes)
api.route('/v1', settingsRoutes)
api.route('/v1', historyRoutes)
api.route('/', heartbeatRoutes)
api.route('/v1/site', siteRoutes)
api.route('/v1/stories', storyRoutes)
