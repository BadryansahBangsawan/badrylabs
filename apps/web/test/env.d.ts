// Bindings that only the tests have, see vitest.config.ts.
declare namespace Cloudflare {
  interface Env {
    HQ_DB: D1Database
    TEST_MIGRATIONS: import('cloudflare:test').D1Migration[]
  }
}
