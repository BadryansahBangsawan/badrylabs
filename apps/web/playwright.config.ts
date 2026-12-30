import { defineConfig } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 5110)

/** Runs against a build with sample data: `vite build --mode sample` first, as `bun run e2e` does. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  forbidOnly: Boolean(process.env.CI),
  // One browser at a time: some tests measure movement, and a busy machine moves differently.
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'id-ID',
    viewport: { width: 1440, height: 900 },
    // The download button names the visitor's system: the same one here and on the Linux of GitHub.
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
  },
  webServer: {
    command: `bun run preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/health`,
  },
})
