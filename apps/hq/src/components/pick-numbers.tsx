import type { OpsMetric } from '@badrylabs/contract'
import { useState } from 'react'
import { formatMetric, type MetricWords } from '../lib/details'
import { BarChart } from './bar-chart'
import { Words } from './hero'

/**
 * Numbers of which one is drawn day by day. Pressing a number with days shows those; a number
 * without them is only a number.
 */
export function PickNumbers({
  name,
  items,
  color,
  now,
  inPanel = false,
  low = false,
}: {
  /** What the numbers are about, for screen readers. */
  name: string
  items: { metric: OpsMetric; words: MetricWords }[]
  color: string
  now: string
  /** In the panel of a business: the bars come first, and there is less room. */
  inPanel?: boolean
  /** Bars that hardly change from day to day need less height. */
  low?: boolean
}) {
  const [picked, setPicked] = useState<string | null>(null)
  const drawable = items.filter(({ metric }) => metric.series?.length)
  const shown = drawable.find(({ metric }) => metric.key === picked) ?? drawable[0]

  const chart = shown?.metric.series && (
    <BarChart
      label={shown.words.label}
      series={shown.metric.series}
      unit={shown.metric.unit}
      word={shown.words.unit}
      color={color}
      now={now}
      quiet={inPanel}
      className={inPanel ? 'h-14' : low ? 'h-20 md:h-[100px]' : 'h-[90px] md:h-[120px]'}
    />
  )
  const columns = inPanel
    ? 'grid-cols-3 gap-1.5'
    : `${items.length === 4 ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5 md:gap-2 lg:grid-cols-6`
  const box = `flex h-full w-full flex-col rounded-field p-3.5 text-left ${inPanel ? '' : 'md:rounded-field-large md:p-4'}`
  return (
    <>
      {inPanel && chart}
      <ul aria-label={name} className={`grid ${columns} ${inPanel ? 'pt-7' : ''}`}>
        {items.map((item) => {
          const { metric, words } = item
          const here = item === shown
          const content = (
            <>
              <span
                className={`flex items-center gap-2 whitespace-nowrap font-semibold text-[19px] leading-[25px] ${inPanel ? '' : 'md:text-[22px] md:leading-[29px]'}`}
              >
                {words.Icon && !inPanel && (
                  <words.Icon
                    aria-hidden="true"
                    className="hidden size-[17px] text-ink-second md:block"
                  />
                )}
                {formatMetric(metric)}{' '}
              </span>
              <span
                className={`wrap-anywhere pt-1.5 text-ink-second text-[13px] leading-[17px] ${inPanel ? '' : 'md:pt-2'}`}
              >
                {words.short ? <Words long={words.label} short={words.short} /> : words.label}
              </span>
            </>
          )
          return (
            <li key={metric.key}>
              {metric.series?.length ? (
                <button
                  type="button"
                  aria-pressed={here}
                  onClick={() => setPicked(metric.key)}
                  className={`press outline-offset-[-2px] ${box} ${here ? 'bg-soft' : 'hover:bg-chart-area'}`}
                >
                  {content}
                </button>
              ) : (
                <div className={box}>{content}</div>
              )}
            </li>
          )
        })}
      </ul>
      {!inPanel && chart && <div className="pt-[18px]">{chart}</div>}
    </>
  )
}
