import { useHydrated } from '../lib/clock'

/** A clock time in the viewer's own zone; the zone's name is in the tooltip. */
export function LocalTime({ at }: { at: string }) {
  const date = new Date(at)
  // The server does not know the viewer's zone and starts from WIB.
  const timeZone = useHydrated() ? undefined : 'Asia/Jakarta'
  const clock = { hour: '2-digit', minute: '2-digit', timeZone } as const
  const time = new Intl.DateTimeFormat('id-ID', clock)
  const full = new Intl.DateTimeFormat('id-ID', {
    ...clock,
    day: 'numeric',
    month: 'long',
    timeZoneName: 'short',
  })
  return (
    <time dateTime={at} title={full.format(date)}>
      {time.format(date)}
    </time>
  )
}
