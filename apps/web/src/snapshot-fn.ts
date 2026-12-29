import { env } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import { readSnapshot } from './server/snapshot'

/** For route loaders. `null` until the first Terbitkan. */
export const getSnapshot = createServerFn().handler(
  async () => (await readSnapshot(env.SNAPSHOT))?.snapshot ?? null,
)
