import type { ReactNode } from 'react'
import { Marker, useMarkerMemory } from './marker'

/** A row of two or three choices with one marked. The children are links made with `Segment`. */
export function Segments({
  label,
  children,
}: {
  label: string
  children: (marker: ReactNode) => ReactNode
}) {
  const last = useMarkerMemory()
  return (
    <nav
      aria-label={label}
      className="relative isolate flex h-12 w-full rounded-full bg-soft p-0.5 md:w-fit"
    >
      {children(<Marker last={last} className="rounded-full bg-selected" />)}
    </nav>
  )
}

export const segmentClass = (here: boolean) =>
  `relative flex h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full px-[18px] text-sm outline-offset-[-2px] md:flex-none ${here ? 'font-semibold' : ''}`
