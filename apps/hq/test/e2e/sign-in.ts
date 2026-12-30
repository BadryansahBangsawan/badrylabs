import { expect, type FullConfig, request } from '@playwright/test'
import { totp } from '../totp'
import { OWNER, readOwner, SESSION_FILE } from './owner'

/** One real session for every test that is not about signing in. */
export default async function signIn({ projects }: FullConfig) {
  const baseURL = projects[0]?.use.baseURL ?? ''
  const context = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } })
  const { email, password } = OWNER
  const first = await context.post('/api/auth/sign-in/email', { data: { email, password } })
  expect(await first.json()).toMatchObject({ twoFactorRedirect: true })
  const code = await totp(readOwner().totpUri)
  expect((await context.post('/api/auth/two-factor/verify-totp', { data: { code } })).ok()).toBe(
    true,
  )
  await context.storageState({ path: SESSION_FILE })
  await context.dispose()
}
