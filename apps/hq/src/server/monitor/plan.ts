/** What each app owns at Cloudflare, from the `wrangler.jsonc` of its repository, and the plan. */
export const APP_RESOURCES = {
  catatkerja: {
    workers: ['catatkerja-api', 'catatkerja-web'],
    databases: ['13257602-996e-48d1-bde4-702a66607dd6'],
    buckets: ['catatkerja-media'],
  },
  catatsaldo: {
    workers: ['catatsaldo-api', 'catatsaldo-site'],
    databases: ['c184d3ae-cea9-464e-b6fb-3f77fd0e3b2e'],
    buckets: ['catatsaldo-backup'],
  },
} as const

/**
 * Included per month with Workers Paid, storage in bytes.
 * https://developers.cloudflare.com/workers/platform/pricing/
 * https://developers.cloudflare.com/d1/platform/pricing/
 * https://developers.cloudflare.com/kv/platform/pricing/
 * https://developers.cloudflare.com/r2/pricing/ (the free tier of every plan)
 */
export const LIMITS = {
  requests: { limit: 10_000_000, name: 'Permintaan Worker' },
  rowsRead: { limit: 25_000_000_000, name: 'Baris D1 dibaca' },
  rowsWritten: { limit: 50_000_000, name: 'Baris D1 ditulis' },
  database: { limit: 5_000_000_000, name: 'Tempat D1' },
  kvReads: { limit: 10_000_000, name: 'Baca KV' },
  kvWrites: { limit: 1_000_000, name: 'Tulis KV' },
  kvDeletes: { limit: 1_000_000, name: 'Hapus KV' },
  kvLists: { limit: 1_000_000, name: 'Daftar KV' },
  kvBytes: { limit: 1_000_000_000, name: 'Tempat KV' },
  photos: { limit: 10_000_000_000, name: 'Tempat R2' },
  classA: { limit: 1_000_000, name: 'Operasi R2 kelas A' },
  classB: { limit: 10_000_000, name: 'Operasi R2 kelas B' },
} as const

export type QuotaKey = keyof typeof LIMITS
