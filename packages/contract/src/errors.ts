import { z } from 'zod'
import { named } from './common'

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

/** A name in the code, so nothing that somebody typed or an answer held fits in. */
const codeName = z.string().regex(/^[\w.$<>-]{1,200}$/)

/** Why the Android app stopped by itself. It sends this when it is opened again. */
export const AndroidCrash = named(
  'AndroidCrash',
  z.object({
    /** The exception and what caused it, outermost first. */
    kinds: z.array(codeName).min(1).max(4),
    /** Class and function, the first of the app itself. */
    place: codeName,
    line: z.int().min(0).max(10_000_000),
    /** `-dev` and the like follow the numbers in a build for tests. */
    versionName: z.string().regex(/^\d{1,4}(\.\d{1,4}){2}(-[a-z]{1,10})?$/),
    /** API level of the phone. */
    android: z.int().min(1).max(1000),
  }),
)
export type AndroidCrash = z.infer<typeof AndroidCrash>
