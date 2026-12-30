import { expect, type Page } from '@playwright/test'
import { sampleAnswer } from '../../src/data/samples'

export interface Sent {
  call: string
  body: unknown
}

/**
 * Answers every call of the dashboard with sample data and keeps what was asked. A test can hold
 * or break the API with `api.down` and choose another day with `api.day`.
 */
export async function serveApi(page: Page, day?: string) {
  const api = { day, down: false, waitMs: 0, reads: [] as string[], changes: [] as Sent[] }
  await page.route(/\/api\/(v1|auth)\//, async (route) => {
    const request = route.request()
    const { pathname, search } = new URL(request.url())
    const reading = request.method() === 'GET'
    if (reading) api.reads.push(pathname + search)
    else {
      const body: unknown = request.postData() ? request.postDataJSON() : null
      api.changes.push({ call: `${request.method()} ${pathname}`, body })
    }
    // Read before the wait: what counts is how the API was when the call came in.
    const state = api.down ? 'gagal' : api.day
    await new Promise((resolve) => setTimeout(resolve, api.waitMs))
    const answer = await sampleAnswer(
      pathname + search,
      state,
      Date.now(),
      request.method(),
      reading ? undefined : request.postDataJSON(),
    )
    const endsSession = pathname === '/api/auth/sign-out' || pathname === '/api/v1/sessions'
    if (!reading && endsSession && answer.ok) await page.context().clearCookies({ name: /session/ })
    await route.fulfill({ status: answer.status, json: await answer.json() })
  })
  return api
}

/** The second read of a page has come, or has said that it does not. */
export const detailsShown = (page: Page) =>
  expect(page.getByRole('status', { name: /^Memuat (rincian|riwayat)$/ })).toHaveCount(0)

/** Opens a page and waits until it answers to touches. */
export async function open(page: Page, path: string) {
  await page.goto(path)
  // React marks what it listens to; before that a click does nothing yet.
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('main') ?? {}).some((key) => key.startsWith('__reactProps')),
  )
  await expect(page.getByRole('status', { name: 'Memuat', exact: true })).toHaveCount(0)
}
