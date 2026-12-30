import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      miniflare: {
        compatibilityDate: '2026-08-15',
        compatibilityFlags: ['nodejs_compat'],
        d1Databases: ['DB'],
        bindings: { MIGRATIONS: await readD1Migrations(`${import.meta.dirname}/migrations`) },
      },
    }),
  ],
  test: { name: 'db', include: ['test/**/*.test.ts'] },
}))
