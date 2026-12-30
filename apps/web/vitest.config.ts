import { join } from 'node:path'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { build } from 'esbuild'
import { defineConfig } from 'vitest/config'
import { DATABASE } from '../../packages/db/src/database.ts'
import { buildDefines } from '../../scripts/build-info.ts'

const compatibility = { compatibilityDate: '2026-08-15', compatibilityFlags: ['nodejs_compat'] }

/** hq's side of the service binding, bundled so it can run next to web in the tests. */
async function hqWorker() {
  const bundle = await build({
    entryPoints: [join(import.meta.dirname, '../hq/src/server/site-entrypoint.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    conditions: ['workerd'],
    external: ['cloudflare:*', 'node:*'],
    define: buildDefines(join(import.meta.dirname, '../hq')),
  })
  return {
    ...compatibility,
    name: 'badrylabs-hq',
    modules: true,
    script: bundle.outputFiles[0]?.text ?? '',
    d1Databases: { DB: DATABASE.id },
    bindings: { TURNSTILE_SECRET_KEY: 'test-secret' },
    // Stands in for Turnstile: nothing in the tests leaves the machine.
    outboundService: () => Response.json({ success: true }),
  }
}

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
        main: join(import.meta.dirname, './src/server/hq.ts'),
        miniflare: {
          workers: [await hqWorker()],
          d1Databases: { HQ_DB: DATABASE.id },
          bindings: { TEST_MIGRATIONS: migrations },
        },
      }),
    ],
    test: { name: 'web', include: ['test/**/*.test.ts'] },
  }
})
