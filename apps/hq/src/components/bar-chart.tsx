import type { OpsMetric } from '@badrylabs/contract'
import { memo, useRef, useState } from 'react'
import { formatMetric, withUnit } from '../lib/details'
import { formatDay } from '../lib/format'
import { dayAfterKey, nearestDay } from '../lib/timeline'

type Series = NonNullable<OpsMetric['series']>

/**
 * One bar per day. Moving over it, tapping or the arrow keys read a day, as on the big line. A flat
 * grey mark is a day with nothing, an empty place a day without data.
 */
export function BarChart({
  label,
  series,
  unit = 'count',
  word,
  color,
  now,
  quiet = false,
  className,
}: {
  label: string
  series: Series
  unit?: OpsMetric['unit']
  /** After the number, as in `8 grup`. */
  word?: string | undefined
  color: string
  /** The WIB day it is. */
  now: string
  /** The line of text under the bars only comes while a day is being read. */
  quiet?: boolean
  /** The height of the bars. */
  className: string
}) {
  const last = series.length - 1
  const [read, setRead] = useState<number | null>(null)
  const chart = useRef<HTMLDivElement>(null)
  const day = read === null ? last : Math.min(read, last)
  const value = series[day]
  const first = series[0]
  if (!value || !first) return null

  const text = (at: Series[number]) =>
    [
      at.date === now ? 'Hari ini' : formatDay(at.date),
      withUnit(formatMetric({ value: at.value, unit }), word),
    ].join(', ')
  const reading = read !== null && day !== last
  const place = `${last > 0 ? (day / last) * 100 : 100}%`

  function follow(event: React.PointerEvent) {
    const box = chart.current?.getBoundingClientRect()
    if (box) setRead(nearestDay((event.clientX - box.left) / box.width, series.length))
  }

  return (
    <div className={quiet ? 'relative' : ''}>
      <div
        ref={chart}
        role="slider"
        tabIndex={0}
        aria-label={`${label} per hari`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={day}
        aria-valuetext={text(value)}
        onPointerDown={follow}
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse' || event.buttons > 0) follow(event)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setRead(null)
        }}
        onBlur={() => setRead(null)}
        onKeyDown={(event) => {
          const next = dayAfterKey(event.key, day, last)
          // Escape closes the panel the chart is in, unless a day is being read.
          if (next === undefined || (event.key === 'Escape' && !reading)) return
          event.preventDefault()
          setRead(next)
        }}
        className={`flex cursor-pointer touch-pan-y select-none items-end gap-1 rounded-[4px] outline-offset-4 ${quiet ? '' : 'md:gap-2'} ${className}`}
      >
        <Bars series={series} color={color} read={reading ? day : null} />
      </div>
      <div
        aria-hidden="true"
        className={`flex h-[18px] justify-between whitespace-nowrap text-[13px] leading-[18px] ${quiet ? 'absolute inset-x-0 top-full mt-1' : 'mt-2.5'}`}
      >
        {!quiet && !reading && last > 0 && (
          <span className="text-ink-second">{formatDay(first.date)}</span>
        )}
        {(!quiet || reading) && (
          <span className="relative ml-auto w-full font-semibold">
            <span
              className="absolute right-0"
              style={reading ? { right: 'auto', left: place, translate: `-${place}` } : undefined}
            >
              {text(value)}
            </span>
          </span>
        )}
      </div>
      <Numbers label={`${label} per hari`} series={series} text={text} />
    </div>
  )
}

const Bars = memo(function Bars({
  series,
  color,
  read,
}: {
  series: Series
  color: string
  read: number | null
}) {
  const max = Math.max(1, ...series.map(({ value }) => value ?? 0))
  return series.map(({ date, value }, day) => (
    <span
      key={date}
      aria-hidden="true"
      className={`min-w-0 flex-1 rounded-[4px] motion-safe:transition-[height,opacity] motion-safe:duration-200 motion-safe:ease-out ${read !== null && read !== day ? 'opacity-40' : ''}`}
      style={
        value === null
          ? { height: 0 }
          : value > 0
            ? { height: `max(5px, ${(value / max) * 100}%)`, backgroundColor: color }
            : { height: 5, backgroundColor: 'var(--neutral)' }
      }
    />
  ))
})

/** The same numbers as text, for screen readers. */
function Numbers({
  label,
  series,
  text,
}: {
  label: string
  series: Series
  text: (day: Series[number]) => string
}) {
  return (
    <div className="sr-only">
      <ul aria-label={label}>
        {series.map((day) => (
          <li key={day.date}>{text(day)}</li>
        ))}
      </ul>
    </div>
  )
}
