import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { openApiDocument } from '../src/openapi'

const written = () => JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'))

describe('openapi.json', () => {
  it('is up to date (bun run openapi:write)', () => {
    expect(written()).toEqual(openApiDocument())
  })

  it('holds every row of the API table', () => {
    const rows = Object.entries(written().paths as Record<string, object>).flatMap(
      ([path, methods]) => Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`),
    )
    expect(rows.sort()).toEqual(
      [
        'GET /api/v1/apps/{slug}/details',
        'GET /api/v1/apps/{slug}/organizations/{id}',
        'GET /api/v1/apps/{slug}/organizations/{id}/events',
        'GET /api/ops/v1/details',
        'GET /api/ops/v1/organizations/{id}',
        'GET /api/ops/v1/organizations/{id}/events',
        'POST /api/public/stories',
        'POST /api/public/visits',
        'GET /api/v1/overview',
        'GET /api/v1/stories',
        'GET /api/v1/stories/{id}',
        'PATCH /api/v1/stories/{id}',
        'DELETE /api/v1/stories/{id}',
        'GET /api/v1/site',
        'PUT /api/v1/site',
        'POST /api/v1/site/publish',
        'POST /api/v1/site/revert',
        'GET /api/v1/alerts',
        'PUT /api/v1/settings',
        'GET /api/v1/settings',
        'GET /api/v1/history',
        'POST /api/v1/devices',
        'DELETE /api/v1/devices',
        'GET /api/v1/security',
        'POST /api/v1/security/password',
        'POST /api/v1/security/authenticator',
        'POST /api/v1/security/authenticator/verify',
        'POST /api/v1/security/recovery-codes',
        'GET /api/v1/sessions',
        'DELETE /api/v1/sessions',
        'DELETE /api/v1/sessions/{id}',
        'GET /api/v1/apps/{slug}/accounts',
        'GET /api/v1/apps/{slug}/organizations',
        'POST /api/v1/apps/{slug}/actions',
        'GET /api/v1/apps/{slug}/audience',
        'GET /api/heartbeat',
        'POST /api/errors/android',
        'GET /api/android/release',
        'GET /api/android/release/{versionCode}',
        'GET /api/ops/v1/health',
        'GET /api/ops/v1/totals',
        'GET /api/ops/v1/accounts',
        'GET /api/ops/v1/organizations',
        'POST /api/ops/v1/actions',
        'GET /api/ops/v1/audience',
      ].sort(),
    )
  })

  it('points only at components that exist', () => {
    const document = written()
    const refs = [...JSON.stringify(document).matchAll(/#\/components\/schemas\/(\w+)/g)]
    for (const [, id] of refs) expect(document.components.schemas).toHaveProperty(id as string)
  })
})
