/**
 * Errors of hq's own server, through the same store as the browsers'. It never calls `logError`:
 * when D1 is what failed, the report is dropped with one line and nothing comes back around.
 * The silence monitor tells the owner about that case.
 */
import { env as bound, waitUntil } from 'cloudflare:workers'
import { recordError } from './store'

/** The first frame of a stack: the file and the line in it. */
const FRAME = /([^\s()/]+):(\d+):\d+\)?$/m

export async function reportServerError(error: unknown, path: string, env = bound as Env) {
  try {
    // Only the name and the place: a message can carry the values of a failed query.
    const { name = 'Error', stack = '' } = (error ?? {}) as Partial<Error>
    const [, file = '', line = '0'] = FRAME.exec(stack) ?? []
    await recordError(env, {
      app: 'hq',
      side: 'server',
      message: name,
      script: `/${file}`,
      line: Number(line),
      path: path || '/',
      version: `${__APP_VERSION__}+${__APP_COMMIT__}`,
    })
  } catch {
    console.warn(JSON.stringify({ message: 'error_not_recorded' }))
  }
}

/** The same, without holding up the answer. */
export function tellOwner(error: unknown, path: string, env?: Env) {
  const work = reportServerError(error, path, env)
  try {
    waitUntil(work)
  } catch {
    // Outside a request there is nothing to keep alive.
  }
}
