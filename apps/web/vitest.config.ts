import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { buildDefines } from '../../scripts/build-info.ts'

export default defineConfig({
  define: buildDefines(import.meta.dirname),
  plugins: [
    cloudflareTest({
      miniflare: { compatibilityDate: '2026-08-15', compatibilityFlags: ['nodejs_compat'] },
    }),
  ],
  test: { name: 'web', include: ['test/**/*.test.ts'] },
})
