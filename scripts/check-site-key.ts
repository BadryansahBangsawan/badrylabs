/**
 * Stops a deploy of web that would ship Cloudflare's test Turnstile key, which lets every bot
 * through. Reads what `vite build` wrote, so it checks exactly what would be deployed.
 *
 * https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const TEST_KEY = /^[123]x0{20}[A-F]{2}$/

export function siteKeyProblem(workerConfig: string): string | null {
  const key: unknown = JSON.parse(workerConfig).env?.TURNSTILE_SITE_KEY?.value
  if (typeof key !== 'string' || !key) return 'The build of web has no TURNSTILE_SITE_KEY.'
  if (TEST_KEY.test(key)) {
    return 'The build of web has a Turnstile test key. Build with TURNSTILE_SITE_KEY set to the site key of the widget.'
  }
  return null
}

if (import.meta.main) {
  const built = join(
    import.meta.dirname,
    '../apps/web/.cloudflare/output/v1/workers/default/worker.config.json',
  )
  const problem = siteKeyProblem(readFileSync(built, 'utf8'))
  if (problem) {
    console.error(problem)
    process.exit(1)
  }
}
