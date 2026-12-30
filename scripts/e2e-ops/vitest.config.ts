import { join } from 'node:path'
import { defineConfig } from 'vitest/config'

/** One stack, one test after the other; a fresh authenticator code is not waited for. */
export default defineConfig({
  root: join(import.meta.dirname, '../..'),
  test: {
    include: ['scripts/e2e-ops/*.e2e.ts'],
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 30_000,
    hookTimeout: 240_000,
  },
})
