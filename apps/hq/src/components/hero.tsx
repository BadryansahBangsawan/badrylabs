import type { CSSProperties, ReactNode } from 'react'

/** `long` is for a laptop, `short` for a phone; both say the same. */
export function Words({ long, short }: { long: ReactNode; short: ReactNode }) {
  return (
    <>
      <span className="md:hidden">{short}</span>
      <span className="hidden md:inline">{long}</span>
    </>
  )
}

/** The one number of a screen, with what it counts and what it is compared to. */
export function Hero({
  value,
  label,
  danger = false,
  children,
  side,
}: {
  value: string
  label: ReactNode
  danger?: boolean
  children?: ReactNode
  side?: ReactNode
}) {
  return (
    <div className="wide flex items-end justify-between gap-6 px-5 pt-5 md:px-0 md:pt-8">
      <div className="flex min-w-0 flex-wrap items-end gap-x-3 md:gap-x-[18px]">
        <h1 className="contents">
          <span
            className={`hero-number font-semibold ${danger ? 'text-danger' : ''}`}
            style={{ '--digits': value.length } as CSSProperties}
          >
            {value}{' '}
          </span>
          <span className="sr-only">{label}</span>
        </h1>
        <div className="min-w-0 pb-2.5 md:pb-3.5">
          <p
            aria-hidden="true"
            className="font-semibold text-[17px] leading-[22px] md:text-section-large md:leading-[26px]"
          >
            {label}
          </p>
          <div className="flex items-center gap-1.5 pt-[5px] text-body text-ink-second leading-[19px]">
            {children}
          </div>
        </div>
      </div>
      {side && <div className="hidden shrink-0 items-center gap-5 pb-3.5 lg:flex">{side}</div>}
    </div>
  )
}
