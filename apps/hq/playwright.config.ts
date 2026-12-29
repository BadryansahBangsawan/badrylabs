import { defineConfig } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 4174)

/** Runs against the built app: `bun run build` first. */
export default defineConfig({
  testDir: 'test/e2e',
  outputDir: '.cloudflare/e2e',
  forbidOnly: Boolean(process.env.CI),
  // One browser at a time.
  workers: 1,
  use: { baseURL: `http://localhost:${port}`, locale: 'id-ID' },
  webServer: {
    command: `bun run preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/health`,
  },
})
