import type { OpsAppSlug } from '@badrylabs/contract'

export interface Target {
  slug: OpsAppSlug
  name: string
  service: Fetcher
  secret: string
}

/** The apps with an operations API. One without its secret is not set up yet and is left alone. */
export function targets(env: Env): Target[] {
  const all = [
    ['catatkerja', 'CatatKerja', env.CATATKERJA, env.CATATKERJA_OPS_SECRET],
    ['catatsaldo', 'CatatSaldo', env.CATATSALDO, env.CATATSALDO_OPS_SECRET],
  ] as const
  return all.flatMap(([slug, name, service, secret]) =>
    secret ? [{ slug, name, service: service as Fetcher, secret }] : [],
  )
}
