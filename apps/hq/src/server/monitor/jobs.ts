import { queuePending } from './deliver'
import { checkHealth } from './health'
import { snapshotTotals } from './snapshot'

/** Everything hq does by itself, from one cron trigger every five minutes. */
export async function runTick(env: Env, now: Date) {
  await checkHealth(env, now)
  await queuePending(env)
  // Once an hour; the run of 16:55 UTC (23:55 WIB) is the last one of the day.
  if (now.getUTCMinutes() >= 55) await snapshotTotals(env, now)
}
