import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/server.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'badrylabs-web',
    // `www` only leads to the plain name, see src/server/www.ts. No workers.dev address.
    domains: ['badrylabs.com', 'www.badrylabs.com'],
    compatibilityDate: '2026-08-15',
    compatibilityFlags: ['nodejs_compat'],
    // Without the log of each request: it would hold the visitor's address and browser.
    observability: { enabled: true, logs: { enabled: true, invocationLogs: false } },
    entrypoint,
    env: {
      // Only web reaches this entrypoint: hq's public address does not serve it.
      HQ: bindings.worker({ worker: 'badrylabs-hq', exportName: 'SiteEntrypoint' }),
      // The public key of the form's Turnstile widget. The default is Cloudflare's test key, which
      // always passes; `bun run deploy` refuses it, see scripts/check-site-key.ts.
      TURNSTILE_SITE_KEY: bindings.text(
        process.env.TURNSTILE_SITE_KEY || '1x00000000000000000000AA',
      ),
      // Written by hq, only read here. Same namespace as in apps/hq/cloudflare.config.ts.
      SNAPSHOT: bindings.kv({ id: 'c3f65eefcfb14704882892059549ac73' }),
    },
  },
})
