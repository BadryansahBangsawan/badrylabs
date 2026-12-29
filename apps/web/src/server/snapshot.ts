import { SiteSnapshot, SNAPSHOT_KEY } from '@badrylabs/contract'

export interface Published {
  snapshot: SiteSnapshot
  /** Exactly what KV holds, so that any change to it changes the cache key. */
  raw: string
}

/** The last snapshot this isolate could read, served when KV fails or holds nonsense. */
let lastGood: Published | null = null

/** web reads KV and never asks hq, so the site stays up while hq is down. */
export async function readSnapshot(kv: KVNamespace): Promise<Published | null> {
  try {
    const raw = await kv.get(SNAPSHOT_KEY, { cacheTtl: 30 })
    if (raw) lastGood = { raw, snapshot: SiteSnapshot.parse(JSON.parse(raw)) }
  } catch (error) {
    console.error(JSON.stringify({ message: 'snapshot_read_failed', error: (error as Error).name }))
  }
  return lastGood
}
