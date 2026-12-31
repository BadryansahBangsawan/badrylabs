import { z } from 'zod'
import { instant, named } from './common'

/** What changed, in one short line each. More than three nobody reads on a phone. */
const lines = z.array(z.string().min(1).max(100)).min(1).max(3)
export const ReleaseNotes = z.object({ id: lines, en: lines })
export type ReleaseNotes = z.infer<typeof ReleaseNotes>

/** A build of the Android app that a phone can install. */
export const AndroidRelease = named(
  'AndroidRelease',
  z.object({
    versionCode: z.int().min(1),
    versionName: z.string().regex(/^\d+\.\d+\.\d+$/),
    /** Bytes of the file. */
    size: z.int().min(1),
    /** SHA-256 of the file, in hex. */
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    notes: ReleaseNotes,
    publishedAt: instant,
  }),
)
export type AndroidRelease = z.infer<typeof AndroidRelease>

export const AndroidReleases = named(
  'AndroidReleases',
  z.object({
    /** `null` before the first release. */
    newest: AndroidRelease.nullable(),
    /** The oldest `versionCode` that hq still serves. */
    minimum: z.int().min(1),
  }),
)
export type AndroidReleases = z.infer<typeof AndroidReleases>
