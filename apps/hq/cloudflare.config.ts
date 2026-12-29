import { bindings, defineConfig, triggers } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'badrylabs-hq',
    compatibilityDate: '2026-08-15',
    compatibilityFlags: ['nodejs_compat'],
    observability: { enabled: true },
    entrypoint,
    // The schedules of src/server/jobs.ts.
    triggers: [
      triggers.scheduled({ schedule: '0 17 * * *' }),
      triggers.scheduled({ schedule: '0 * * * *' }),
    ],
    env: {
      // Same values as packages/db/src/database.ts. Importing that module here stops `vite dev`
      // from loading it in the Worker; scripts/database.test.ts keeps the two equal.
      DB: bindings.d1({ id: '7b3f2c1a-9d84-4e6b-a5f0-2c8e1b94d637', name: 'badrylabs' }),
      // The published site. web binds the same namespace; scripts/database.test.ts keeps them equal.
      SNAPSHOT: bindings.kv({ id: 'badrylabs-site-snapshot' }),
      TURNSTILE_SECRET_KEY: bindings.secret(),
      GITHUB_TOKEN: bindings.secret(),
    },
  },
})
