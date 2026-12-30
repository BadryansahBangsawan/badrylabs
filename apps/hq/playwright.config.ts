import { defineConfig } from '@playwright/test'
import { SESSION_FILE } from './test/e2e/owner'

const port = Number(process.env.E2E_PORT ?? 4174)
const baseURL = `http://localhost:${port}`

// The days of the samples are those of WIB.
const use = { baseURL, locale: 'id-ID', timezoneId: 'Asia/Jakarta' }

/**
 * Runs against the built app: `bun run build` first. `E2E=server` walks through everything on the
 * real API and database; without it the screens are tested with answers the test chooses.
 */
const kind = process.env.E2E === 'server' ? 'server' : 'screens'

export default defineConfig({
  testDir: 'test/e2e',
  outputDir: '.cloudflare/e2e',
  forbidOnly: Boolean(process.env.CI),
  // One browser at a time.
  workers: 1,
  use,
  ...(kind === 'server'
    ? { testMatch: 'server.spec.ts' }
    : {
        testIgnore: 'server.spec.ts',
        globalSetup: './test/e2e/sign-in.ts',
        use: { ...use, storageState: SESSION_FILE },
      }),
  webServer: {
    command: `bun test/e2e/serve.ts ${port} ${kind}`,
    url: `${baseURL}/health`,
    // Its reads fail on purpose there, each with a long line.
    stderr: kind === 'server' ? 'pipe' : 'ignore',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
