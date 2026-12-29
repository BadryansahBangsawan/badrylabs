import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'badrylabs-hq',
    compatibilityDate: '2026-08-15',
    compatibilityFlags: ['nodejs_compat'],
    // The invocation log holds the whole address, query included; src/server/log.ts replaces it.
    observability: { enabled: true, logs: { enabled: true, invocationLogs: false } },
    entrypoint,
    env: {
      // Same values as packages/db/src/database.ts. Importing that module here stops `vite dev`
      // from loading it in the Worker; scripts/database.test.ts keeps the two equal.
      DB: bindings.d1({ id: '7b3f2c1a-9d84-4e6b-a5f0-2c8e1b94d637', name: 'badrylabs' }),
      // Signs sessions and encrypts the TOTP secret and recovery codes.
      BETTER_AUTH_SECRET: bindings.secret(),
    },
  },
})
