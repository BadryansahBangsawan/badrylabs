import { createDb, schema } from '@badrylabs/db'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAuthMiddleware } from 'better-auth/api'
import { bearer, twoFactor } from 'better-auth/plugins'
import { log, redact } from '../log'
import { PASSWORD_MIN } from './password'

const DAY = 24 * 60 * 60

export function createAuth(env: Env, origin: string, requestId?: string) {
  // Without this the library would sign sessions with a public default.
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
    throw new Error('BETTER_AUTH_SECRET is missing or shorter than 32 characters')
  }
  return betterAuth({
    appName: 'badry.labs',
    baseURL: origin,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(createDb(env.DB), { provider: 'sqlite', schema }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: PASSWORD_MIN },
    // No cookie cache: a revoked session must fail on its next request.
    session: { expiresIn: 30 * DAY, updateAge: DAY },
    plugins: [twoFactor(), bearer({ requireSignature: true })],
    // Counted in D1, because memory is not shared between isolates.
    rateLimit: { enabled: true, storage: 'database' },
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
    databaseHooks: { user: { create: { before: async () => false } } },
    hooks: {
      // A trusted browser would skip the code for a month.
      before: createAuthMiddleware(async (ctx) => {
        if (!ctx.body?.trustDevice) return
        return { context: { body: { ...ctx.body, trustDevice: false } } }
      }),
    },
    // Left to itself the library prints a failed query with its values. Thrown, it reaches the
    // `onError` of the API, which logs the name and the place only.
    onAPIError: { throw: true },
    // The library passes addresses and tokens as extra arguments; only the message is kept.
    logger: {
      level: 'warn',
      log: (level, message) => log(level, 'auth', { requestId, detail: redact(message) }),
    },
  })
}
