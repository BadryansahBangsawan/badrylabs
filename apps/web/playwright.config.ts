import { defineConfig } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 5110)

/** Runs against the built site: `bun run build:web` first. */
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  // One browser at a time: these tests measure movement, and a busy machine moves differently.
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `bun run preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: true,
  },
})
