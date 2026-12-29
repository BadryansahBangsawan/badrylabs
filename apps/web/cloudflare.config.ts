import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'badrylabs-web',
    compatibilityDate: '2026-08-15',
    compatibilityFlags: ['nodejs_compat'],
    observability: { enabled: true },
    entrypoint,
    env: {
      // Only web reaches this entrypoint: hq's public address does not serve it.
      HQ: bindings.worker({ worker: 'badrylabs-hq', exportName: 'SiteEntrypoint' }),
      // Written by hq, only read here. Same namespace as in apps/hq/cloudflare.config.ts.
      SNAPSHOT: bindings.kv({ id: 'badrylabs-site-snapshot' }),
    },
  },
})
