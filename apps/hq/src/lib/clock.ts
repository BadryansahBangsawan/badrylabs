import { useEffect, useState, useSyncExternalStore } from 'react'

const never = () => () => {}

/** False in the first HTML and while it wakes up, true from then on. */
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  )

/**
 * The time on the server's clock: when the answer was made, plus how long this tab has had it.
 * A wrong clock on the device then changes nothing.
 */
export function useServerNow(generatedAt: string, receivedAt: number, everyMs: number): number {
  const made = Date.parse(generatedAt)
  const [now, setNow] = useState(made)
  useEffect(() => {
    const tick = () => setNow(made + Math.max(0, Date.now() - receivedAt))
    tick()
    const timer = setInterval(tick, everyMs)
    return () => clearInterval(timer)
  }, [made, receivedAt, everyMs])
  return Math.max(now, made)
}
