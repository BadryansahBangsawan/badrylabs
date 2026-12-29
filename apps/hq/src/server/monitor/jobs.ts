import { backUpIfDue } from './backup'
import { queuePending } from './deliver'
import { checkHealth } from './health'
import { snapshotTotals } from './snapshot'

/** Everything hq does by itself, from one cron trigger every five minutes. */
export async function runTick(env: Env, now: Date) {
  const failed: unknown[] = []
  // One job that fails must not keep the others from running.
  const run = async (job: string, work: () => Promise<unknown>) => {
    try {
      await work()
    } catch (error) {
      console.error(JSON.stringify({ job, error: (error as Error).name }))
      failed.push(error)
    }
  }
  await run('health', () => checkHealth(env, now))
  await run('alerts', () => queuePending(env))
  // Once an hour; the run of 16:55 UTC (23:55 WIB) is the last one of the day.
  if (now.getUTCMinutes() >= 55) await run('snapshot', () => snapshotTotals(env, now))
  await run('backup', () => backUpIfDue(env, now))
  // Marks the cron run as failed in Cloudflare.
  if (failed.length > 0) throw new AggregateError(failed, 'some jobs failed')
}
