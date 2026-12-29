import { z } from 'zod'

const path = z.string().max(500).startsWith('/')

/** What a browser or the public site says about an error. See `@badrylabs/ui/report`. */
export const ErrorReport = z.object({
  message: z.string().min(1).max(1000),
  /** Path of the script on its own origin. */
  script: path,
  line: z.int().min(0).max(10_000_000),
  path,
  version: z.string().regex(/^[A-Za-z0-9.+_-]{1,40}$/),
})
export type ErrorReport = z.infer<typeof ErrorReport>

/** The same, with where it happened. Only web's Worker may name the side. */
export const SiteErrorReport = ErrorReport.extend({
  side: z.enum(['browser', 'server']).default('browser'),
})
export type SiteErrorReport = z.infer<typeof SiteErrorReport>
