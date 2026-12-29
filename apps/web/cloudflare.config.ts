import { defineConfig } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'badrylabs-web',
    compatibilityDate: '2026-08-15',
    compatibilityFlags: ['nodejs_compat'],
    observability: { enabled: true },
    entrypoint,
  },
})
