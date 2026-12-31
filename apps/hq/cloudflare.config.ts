import { bindings, defineConfig, triggers } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'badrylabs-hq',
    domains: ['hq.badrylabs.com'],
    compatibilityDate: '2026-08-15',
    compatibilityFlags: ['nodejs_compat'],
    // The invocation log holds the whole address, query included; src/server/log.ts replaces it.
    observability: { enabled: true, logs: { enabled: true, invocationLogs: false } },
    entrypoint,
    // One schedule for every job, see src/server/monitor/jobs.ts.
    triggers: [
      triggers.scheduled({ schedule: '*/5 * * * *' }),
      // One consumer at a time, so a message cannot be sent by two of them.
      triggers.queue({ name: 'badrylabs-alerts', maxConcurrency: 1, maxBatchTimeout: 1 }),
    ],
    env: {
      // Same values as packages/db/src/database.ts. Importing that module here stops `vite dev`
      // from loading it in the Worker; scripts/database.test.ts keeps the two equal.
      DB: bindings.d1({ id: '719d7108-a0a4-417f-80f6-170309f073f0', name: 'badrylabs' }),
      // Signs sessions and encrypts the TOTP secret and recovery codes.
      BETTER_AUTH_SECRET: bindings.secret(),
      ALERTS: bindings.queue({ name: 'badrylabs-alerts' }),
      BACKUPS: bindings.r2({ name: 'badrylabs-backup' }),
      // The Android app, put there by scripts/release-android.ts.
      RELEASES: bindings.r2({ name: 'badrylabs-releases' }),
      // The operations APIs of the two live apps, reached without the public internet.
      CATATKERJA: bindings.worker({ worker: 'catatkerja-api' }),
      CATATSALDO: bindings.worker({ worker: 'catatsaldo-api' }),
      // The published site. web binds the same namespace; scripts/database.test.ts keeps them equal.
      SNAPSHOT: bindings.kv({ id: 'c3f65eefcfb14704882892059549ac73' }),
    },
  },
})
