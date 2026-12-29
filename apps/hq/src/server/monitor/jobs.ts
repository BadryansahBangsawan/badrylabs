import { reportServerError } from '../errors/report'
import { forgetErrors } from '../errors/store'
import { syncGithub } from '../github'
import { forgetVisitors } from '../record-visit'
import { copyToKv } from '../site'
import { backUpIfDue } from './backup'
import { syncCloudflare } from './cloudflare'
import { queuePending } from './deliver'
import { checkHealth } from './health'
import { beat } from './heartbeat'
import { isWatched, settleJob } from './job-alerts'
import { syncPlay } from './play'
import { snapshotTotals } from './snapshot'

/** Everything hq does by itself, from one cron trigger every five minutes. */
export async function runTick(env: Env, now: Date) {
  const failed: unknown[] = []
  // One job that fails must not keep the others from running. `false` is a job that failed and
  // logged why itself; `undefined` is one that had nothing to do.
  const run = async (job: string, work: () => Promise<unknown>) => {
    let result: unknown
    try {
      result = await work()
    } catch (error) {
      console.error(JSON.stringify({ job, error: (error as Error).name }))
      failed.push(error)
      result = false
      // A watched job has its own message after two failures.
      if (!isWatched(job)) await reportServerError(error, `/cron/${job}`, env)
    }
    if (isWatched(job) && typeof result === 'boolean') {
      await settleJob(env, job, result, now).catch((error) => failed.push(error))
    }
  }
  await run('health', () => checkHealth(env, now))
  await run('alerts', () => queuePending(env))
  // What the outside check reads: a run counts when it checked the apps and queued the alerts.
  if (failed.length === 0) await run('heartbeat', () => beat(env, now))
  if (now.getUTCMinutes() < 5) {
    // The first of these runs in a WIB day is at midnight.
    await run('visitors', () => forgetVisitors(env, now.getTime()))
    await run('errors', () => forgetErrors(env, now.getTime()))
    await run('github', () => syncGithub(env, now.getTime()))
    await run('cloudflare', () => syncCloudflare(env, now))
    await run('play', () => syncPlay(env, now))
    // Puts the new changes line on the site, and repairs a publication whose copy failed.
    await run('site', () => copyToKv(env))
  }
  // Once an hour; the run of 16:55 UTC (23:55 WIB) is the last one of the day.
  if (now.getUTCMinutes() >= 55) await run('snapshot', () => snapshotTotals(env, now))
  await run('backup', () => backUpIfDue(env, now))
  // Marks the cron run as failed in Cloudflare.
  if (failed.length > 0) throw new AggregateError(failed, 'some jobs failed')
}
