import { Link, type LinkProps } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { RowChevron, RowIcon, type RowLook, RowText } from './row'

export function Section({
  title,
  side,
  empty = false,
  wide = false,
  children,
}: {
  title: string
  side?: string | null | undefined
  empty?: string | false
  /** Both columns of a laptop. */
  wide?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={`min-w-0 ${wide ? 'md:col-span-2' : ''}`}>
      <div className="flex h-11 items-center justify-between gap-3">
        <h2 id={id} className="min-w-0 truncate font-semibold text-section">
          {title}
        </h2>
        {side && <p className="shrink-0 text-ink-second text-sm">{side}</p>}
      </div>
      {empty ? <p className="py-3 text-body text-ink-second">{empty}</p> : children}
    </section>
  )
}

export function Row({
  Icon,
  look,
  title,
  note,
  side,
  url,
}: {
  Icon: LucideIcon
  look?: RowLook
  title: string
  note: ReactNode
  side?: string
  url?: string | null
}) {
  const box = 'flex h-[72px] items-center gap-3.5'
  const content = (
    <>
      <RowIcon Icon={Icon} look={look} />
      <RowText title={title} note={note} />
      {side && <span className="shrink-0 font-semibold text-sm">{side}</span>}
      {url && <RowChevron />}
    </>
  )
  return (
    <li className="border-line not-first:border-t">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className={`${box} outline-offset-[-2px]`}>
          {content}
        </a>
      ) : (
        <div className={box}>{content}</div>
      )}
    </li>
  )
}

/** A row whose number is the point. `to` or `url` is where it leads, if anywhere. */
export function ValueRow({
  Icon,
  look,
  title,
  value,
  calm = false,
  to,
  url,
}: {
  Icon?: LucideIcon | undefined
  look?: RowLook
  title: string
  value: string
  /** Nothing to do: the number steps back. */
  calm?: boolean
  to?: Pick<LinkProps, 'to' | 'search'> | undefined
  url?: string | undefined
}) {
  const box = 'flex min-h-18 items-center gap-3.5 py-3 outline-offset-[-2px]'
  const content = (
    <>
      {Icon && <RowIcon Icon={Icon} look={look} />}
      <span className="wrap-anywhere min-w-0 flex-1 font-semibold text-base leading-[21px]">
        {title}
      </span>
      <span
        className={`shrink-0 font-semibold text-body ${calm ? 'text-ink-second' : ''} ${to || url ? 'pr-1' : ''}`}
      >
        {value}
      </span>
      {(to || url) && <RowChevron />}
    </>
  )
  return (
    <li className="border-line not-first:border-t">
      {to ? (
        <Link {...to} className={box}>
          {content}
        </Link>
      ) : url ? (
        <a href={url} target="_blank" rel="noreferrer" className={box}>
          {content}
        </a>
      ) : (
        <div className={box}>{content}</div>
      )}
    </li>
  )
}

/** A name, its number and how much of the whole that is. */
export function BarRow({
  name,
  value,
  share,
  color = 'var(--ink)',
  danger = false,
  small = false,
}: {
  name: string
  value: string
  /** 0 to 1; `null` without a number. */
  share: number | null
  color?: string
  danger?: boolean
  /** The number is a sentence, as `8,4 GB dari 10 GB`. */
  small?: boolean
}) {
  return (
    <li className={small ? 'h-[58px] pt-[11px]' : 'h-[57px] pt-[7px]'}>
      <div className="flex items-center justify-between gap-3 leading-[19px]">
        <span className="min-w-0 truncate text-body" title={name}>
          {name}
        </span>
        <span
          className={`shrink-0 font-semibold ${small ? 'text-sm' : 'text-body'} ${danger ? 'text-danger' : ''}`}
        >
          {value}
        </span>
      </div>
      <div aria-hidden="true" className="mt-[9px] h-2 overflow-hidden rounded-full bg-soft">
        {share !== null && share > 0 && (
          <div
            className="h-full min-w-2 rounded-full motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out"
            style={{
              width: `${Math.min(1, share) * 100}%`,
              backgroundColor: danger ? 'var(--danger-fill)' : color,
            }}
          />
        )}
      </div>
    </li>
  )
}

/** What a part shows when its numbers did not come. The rest of the page stays. */
export function PartFailed({
  text,
  busy,
  onRetry,
}: {
  text: string
  busy: boolean
  onRetry: () => void
}) {
  return (
    <div role="alert" className="flex min-h-18 items-center justify-between gap-3">
      <p className="text-body">{text}</p>
      <button
        type="button"
        aria-disabled={busy}
        onClick={busy ? undefined : onRetry}
        className="press h-11 shrink-0 rounded-full bg-soft px-4 font-semibold text-sm aria-disabled:cursor-progress aria-disabled:opacity-60"
      >
        Coba lagi
      </button>
    </div>
  )
}

const Bone = ({ className }: { className: string }) => (
  <span className={`block bg-soft ${className}`} />
)

/** A part that is on its way, as high as it will be. */
export function BoneSection({ rows, bars }: { rows?: number; bars?: number }) {
  return (
    <div>
      <div className="flex h-11 items-center">
        <Bone className="h-4 w-28 rounded-full" />
      </div>
      {rows && <div className="h-2" />}
      {Array.from({ length: rows ?? 0 }, (_, row) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they are all the same.
        <div key={row} className="flex h-[73px] items-center gap-3.5">
          <Bone className="size-11 rounded-logo" />
          <Bone className="h-4 w-32 rounded-full" />
        </div>
      ))}
      {Array.from({ length: bars ?? 0 }, (_, bar) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they are all the same.
        <div key={bar} className="h-[57px] pt-[10px]">
          <Bone className="h-3 w-24 rounded-full" />
          <Bone className="mt-[13px] h-2 rounded-full" />
        </div>
      ))}
    </div>
  )
}
