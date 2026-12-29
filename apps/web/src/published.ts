import { env } from 'cloudflare:workers'
import { firstSite, type SiteSnapshot } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { readSnapshot } from './server/snapshot'

/** What the owner published last; the content the site starts with until the first Terbitkan. */
export const publishedSite = async (): Promise<SiteSnapshot> =>
  // The browser tests build with `--mode sample`: the first content, with days for the line.
  import.meta.env.MODE === 'sample'
    ? { ...firstSite, changes: samples.publishSite.normal.changes }
    : ((await readSnapshot(env.SNAPSHOT))?.snapshot ?? firstSite)

/** The public key of the form's Turnstile widget, see `cloudflare.config.ts`. */
export const turnstileSiteKey = (): string => env.TURNSTILE_SITE_KEY
