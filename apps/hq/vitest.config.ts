import { join } from 'node:path'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { buildDefines } from '../../scripts/build-info.ts'

export default defineConfig(async () => {
  const migrations = await readD1Migrations(
    join(import.meta.dirname, '../../packages/db/migrations'),
  )
  return {
    define: buildDefines(import.meta.dirname),
    plugins: [
      cloudflareTest({
        config: join(import.meta.dirname, 'cloudflare.config.ts'),
        // The real entry needs TanStack Start's build; the tests call the server modules.
        main: join(import.meta.dirname, './src/server/site-entrypoint.ts'),
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            BETTER_AUTH_SECRET: 'test-only-secret-not-used-anywhere-else',
          },
          // The live apps are not here; tests pass their own stubs where it matters.
          serviceBindings: {
            CATATKERJA: () => new Response(null, { status: 404 }),
            CATATSALDO: () => new Response(null, { status: 404 }),
          },
        },
      }),
    ],
    test: { name: 'hq', include: ['test/**/*.test.ts'] },
  }
})
