import type { DayValue } from '@badrylabs/contract'
import { Hammer, Rocket, Star, ZapOff } from 'lucide-react'
import { type CSSProperties, memo, useMemo, useRef, useState } from 'react'
import { formatCount, formatDay } from '../lib/format'
import {
  curve,
  dayAfterKey,
  type LineEvent,
  nearestDay,
  type Pin,
  placePins,
  pointsOf,
  ticksOf,
} from '../lib/timeline'
import { AppLogo } from './app-logo'
import { InstagramIcon } from './instagram-icon'

const share = (value: number) => `${+(value * 100).toFixed(3)}%`

const LOOKS = {
  down: { Icon: ZapOff, color: 'bg-danger-fill text-white' },
  release: { Icon: Rocket, color: 'bg-ink text-page' },
  review: { Icon: Star, color: 'bg-review text-brand-ink' },
  build_failed: { Icon: Hammer, color: 'bg-danger-fill text-white' },
  instagram: { Icon: InstagramIcon, color: 'bg-ink text-page' },
}
type PinKind = keyof typeof LOOKS | 'app'

/** A phone has room for what changes the line: outages and releases. The table has them all. */
const PHONE_KINDS: PinKind[] = ['down', 'release', 'app', 'instagram']
const LAPTOP_KINDS = ['app', ...Object.keys(LOOKS)] as PinKind[]

interface Data {
  line: DayValue[]
  events: LineEvent[]
}

/**
 * One line from edge to edge that ends in today, the ember ball. Moving over it, dragging, tapping
 * or the arrow keys send the ball to another day; leaving brings it back.
 */
export function Timeline({
  line,
  events,
  color = 'var(--ink)',
  quiet,
  label = 'Orang aktif per hari',
  unit = 'orang',
  now,
}: Data & {
  color?: string
  /** What the line counts, for screen readers. */
  label?: string
  /** What stands after a number. */
  unit?: string
  /** The day it is, for a line that can end before it. */
  now?: string
  /** Old data: the line steps back. */
  quiet: boolean
}) {
  const today = line.length - 1
  const [read, setRead] = useState<number | null>(null)
  const [held, setHeld] = useState(false)
  const field = useRef<HTMLDivElement>(null)
  const ball = useRef<HTMLDivElement>(null)
  const points = useMemo(() => pointsOf(line), [line])

  // A shorter period may arrive while an older day is being read.
  const day = read === null ? today : Math.min(read, today)
  const value = line[day]
  const point = points[day]
  if (!value || !point) return null

  const empty = line.every((candidate) => candidate.value === 0)
  const reading = day !== today
  const happened = events.filter((event) => event.date === value.date).map((event) => event.label)
  const isToday = !reading && (now === undefined || value.date === now)
  const text = `${isToday ? 'Hari ini' : formatDay(value.date)}, ${formatCount(value.value)} ${unit}`
  const labelAt = share(reading ? point.x : 1)

  function follow(event: React.PointerEvent) {
    const box = field.current?.getBoundingClientRect()
    if (!box) return
    const pin = (event.target as Element).closest<HTMLElement>('[data-day]')
    setRead(
      pin
        ? Number(pin.dataset.day)
        : nearestDay((event.clientX - box.left) / box.width, line.length),
    )
  }

  function press(event: React.KeyboardEvent) {
    const next = dayAfterKey(event.key, day, today)
    if (next === undefined) return
    event.preventDefault()
    setRead(next)
  }

  return (
    <section aria-label={label} className="relative">
      <div
        onPointerDown={(event) => {
          if (event.button !== 0) return
          // The ball keeps the focus, so the arrow keys go on from here and leaving resets it.
          event.preventDefault()
          // The ring is for the keyboard.
          ball.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
          event.currentTarget.setPointerCapture(event.pointerId)
          setHeld(true)
          follow(event)
        }}
        onPointerMove={(event) => {
          if (held || event.pointerType === 'mouse') follow(event)
        }}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => {
          setHeld(false)
          setRead(null)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setRead(null)
        }}
        className="relative h-[228px] cursor-pointer touch-pan-y select-none overflow-x-clip md:h-[312px]"
      >
        <div
          ref={field}
          // Without a single person the ball would lie on the words below: ten pixels keep it off.
          className={`absolute top-[76px] right-10 left-0 md:top-14 md:right-16 ${empty ? 'bottom-[10px]' : 'bottom-0'}`}
        >
          <Line line={line} events={events} color={color} quiet={quiet} empty={empty} />
          <div
            className={`pointer-events-none absolute inset-0 ${held ? '' : 'motion-safe:transition-transform motion-safe:duration-[420ms] motion-safe:ease-(--spring)'}`}
            style={{ transform: `translate(${share(point.x)}, ${share(point.y)})` }}
          >
            <div
              ref={ball}
              role="slider"
              tabIndex={0}
              aria-label="Hari"
              aria-valuemin={0}
              aria-valuemax={today}
              aria-valuenow={day}
              aria-valuetext={[text, ...happened].join(', ')}
              onKeyDown={press}
              onBlur={() => setRead(null)}
              className="pointer-events-auto absolute -top-[17px] -left-[17px] size-[34px] cursor-grab touch-none rounded-full bg-today shadow-[0_0_0_3px_var(--page)] outline-offset-4 active:cursor-grabbing md:-top-[22px] md:-left-[22px] md:size-11"
            />
          </div>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="relative mt-2 h-5 whitespace-nowrap text-[13px] leading-5 md:mt-3"
      >
        <Dates line={line} hidden={reading} crowded={text.length > 18} />
        <div className="absolute inset-y-0 right-5 left-5 md:right-[42px]">
          <span
            className="absolute max-w-full truncate font-semibold"
            style={{ left: labelAt, transform: `translateX(-${labelAt})` }}
          >
            {[text, ...(reading ? happened : [])].join(' · ')}
          </span>
        </div>
      </div>
      <Table line={line} events={events} label={label} unit={unit} />
    </section>
  )
}

const Dates = memo(function Dates({
  line,
  hidden,
  crowded,
}: {
  line: DayValue[]
  hidden: boolean
  /** The words for today are long: on a tablet the last date makes room. */
  crowded: boolean
}) {
  const last = line.length - 1
  const first = line[0]
  if (!first || last === 0) return null
  return (
    <div className={`text-ink-second ${hidden ? 'invisible' : ''}`}>
      <span className="absolute left-5 md:hidden">{formatDay(first.date)}</span>
      <div className="absolute inset-y-0 right-16 left-0 hidden md:block">
        {ticksOf(line).map(({ day, label }) => (
          <span
            key={day}
            className={`absolute -translate-x-1/2 ${crowded && day / last > 0.75 ? 'hidden lg:inline' : ''}`}
            style={{ left: share(day / last) }}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
})

/** Everything that stays still while days are being read. */
const Line = memo(function Line({
  line,
  events,
  color,
  quiet,
  empty,
}: Data & { color: string; quiet: boolean; empty: boolean }) {
  const points = pointsOf(line)
  const path = curve(points.length === 1 ? [{ x: 0, y: points[0]?.y ?? 1 }, ...points] : points)
  // How many days apart two pins must be, on the narrowest screen of each layout.
  const gap = (pin: number, width: number) =>
    Math.ceil((pin * Math.max(1, line.length - 1)) / width)
  return (
    <>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 size-full overflow-visible"
      >
        {!empty && <path d={`${path}V100H0Z`} fill="var(--chart-area)" />}
        <path
          d={path}
          fill="none"
          stroke={quiet ? 'var(--ink-second)' : color}
          strokeOpacity={quiet ? 0.75 : 1}
          vectorEffect="non-scaling-stroke"
          className="stroke-3 md:stroke-[3.5px]"
        />
      </svg>
      <Pins
        pins={placePins(events, line, PHONE_KINDS, gap(34, 330))}
        points={points}
        className="[--lift:31px] [--place:38px] md:hidden"
      />
      <Pins
        pins={placePins(events, line, LAPTOP_KINDS, gap(40, 704))}
        points={points}
        className="hidden [--lift:36px] [--place:47px] md:block lg:hidden"
      />
      <Pins
        pins={placePins(events, line, LAPTOP_KINDS, gap(40, 960))}
        points={points}
        className="hidden [--lift:36px] [--place:47px] lg:block"
      />
    </>
  )
})

function Pins({
  pins,
  points,
  className,
}: {
  pins: Pin[]
  points: { x: number; y: number }[]
  className: string
}) {
  const newestRelease = pins.find((pin) => pin.event.kind === 'release')
  const x = (pin: Pin) => points[pin.anchor]?.x ?? 0
  const hasRoom = (pin: Pin) =>
    x(pin) < 0.85 && !pins.some((other) => x(other) > x(pin) && x(other) - x(pin) < 0.15)
  return (
    <div className={className}>
      {pins.map((pin) => {
        // Beside the ball a pin sits lower: the ball is on the line, not above it.
        const lift = pin.anchor === points.length - 1 ? '19px' : 'var(--lift)'
        return (
          <span
            key={pin.event.id}
            data-day={pin.day}
            title={`${formatDay(pin.event.date)}, ${pin.event.label}`}
            className="absolute flex -translate-x-[17px] -translate-y-1/2 items-center md:-translate-x-[22px]"
            style={
              {
                left: `max(22px, ${share(x(pin))} - ${pin.shift} * var(--place))`,
                top: `calc(${share(points[pin.anchor]?.y ?? 1)} - ${lift})`,
              } as CSSProperties
            }
          >
            <PinFace event={pin.event} />
            {pin === newestRelease && pin.shift === 0 && hasRoom(pin) && (
              <span className="absolute left-full hidden whitespace-nowrap pl-2 font-semibold text-sm md:inline">
                {pin.event.label}
              </span>
            )}
          </span>
        )
      })}
    </div>
  )
}

function PinFace({ event }: { event: LineEvent }) {
  if (event.kind === 'app') {
    return event.app ? (
      <span className="grid size-[34px] place-items-center md:size-11">
        <AppLogo app={event.app} className="size-[30px] rounded-lg md:size-10 md:rounded-[11px]" />
      </span>
    ) : null
  }
  const { Icon, color } = LOOKS[event.kind as keyof typeof LOOKS]
  return (
    <span
      className={`grid size-[34px] place-items-center rounded-full border-3 border-page md:size-11 ${color}`}
    >
      <Icon aria-hidden="true" className="size-[15px] md:size-[19px]" />
    </span>
  )
}

/** The same numbers as text, for screen readers. */
const Table = memo(function Table({
  line,
  events,
  label,
  unit,
}: Data & { label: string; unit: string }) {
  return (
    <div className="sr-only">
      <table>
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Hari</th>
            <th scope="col" className="capitalize">
              {unit}
            </th>
            <th scope="col">Kejadian</th>
          </tr>
        </thead>
        <tbody>
          {line.map((day) => (
            <tr key={day.date}>
              <th scope="row">{formatDay(day.date)}</th>
              <td>{formatCount(day.value)}</td>
              <td>
                {events
                  .filter((event) => event.date === day.date)
                  .map((event) => event.label)
                  .join(', ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})
