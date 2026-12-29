import { forgetVisitors } from './record-visit'
import { copyToKv } from './site'

/** 00:00 WIB. */
export const NIGHTLY = '0 17 * * *'
export const HOURLY = '0 * * * *'

/** The scheduled work of the public site. */
export async function runSiteJobs(cron: string, env: Env) {
  if (cron === NIGHTLY) await forgetVisitors(env)
  if (cron === HOURLY) await copyToKv(env)
}
