/** What the first HTML waits for an app behind hq. */
const PATIENCE_MS = 1500

/**
 * For the loader of a screen that asks another app: the first HTML waits for the rows, but not for
 * an app that hangs. The browser asks again then, behind the skeleton. In the browser it never waits.
 */
export async function soon(ready: Promise<unknown>[]) {
  if (!import.meta.env.SSR) return
  await Promise.race([
    Promise.all(ready),
    new Promise((resolve) => setTimeout(resolve, PATIENCE_MS)),
  ])
}
