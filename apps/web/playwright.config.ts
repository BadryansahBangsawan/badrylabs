import { defineConfig } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 3000)

export default defineConfig({
  testDir: 'test/e2e',
  outputDir: 'test-results',
  // One browser at a time against one dev server.
  workers: 1,
  use: { baseURL: `http://localhost:${port}`, locale: 'id-ID' },
  webServer: {
    command: `bun run dev --port ${port}`,
    url: `http://localhost:${port}/health`,
    reuseExistingServer: true,
  },
})
