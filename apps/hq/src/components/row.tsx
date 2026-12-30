import { ChevronRight, type LucideIcon } from 'lucide-react'
import { type ReactNode, useId } from 'react'

const LOOKS = {
  plain: 'bg-soft',
  ok: 'bg-soft text-ok',
  danger: 'bg-danger-soft text-danger',
  /** Nobody knows how it ended. */
  unsure: 'border-2 border-ink-second border-dashed',
}
export type RowLook = keyof typeof LOOKS

export function RowIcon({ Icon, look = 'plain' }: { Icon: LucideIcon; look?: RowLook }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-11 shrink-0 place-items-center rounded-logo ${LOOKS[look]}`}
    >
      <Icon className="size-[19px]" />
    </span>
  )
}

/** The two lines of a row. A long title is cut and stays readable in its tooltip. */
export function RowText({
  title,
  note,
  large = false,
}: {
  title: string
  note?: ReactNode
  large?: boolean
}) {
  return (
    <span className="min-w-0 flex-1 text-left">
      <span
        className={`block truncate font-semibold ${large ? 'text-base leading-[21px]' : 'text-body leading-[19px]'}`}
        title={title}
      >
        {title}
      </span>
      {note && (
        <span
          className={`block truncate pt-[3px] text-ink-second leading-[17px] ${large ? 'text-sm' : 'text-[13px]'}`}
        >
          {note}
        </span>
      )}
    </span>
  )
}

export const RowChevron = () => (
  <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-ink-second" />
)

export function SettingsSection({
  title,
  side,
  children,
}: {
  title: string
  side?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <div className="flex h-11 items-center justify-between gap-3">
        <h2 id={id} className="font-semibold text-section tracking-[-0.3px]">
          {title}
        </h2>
        {side && <p className="text-ink-second text-sm">{side}</p>}
      </div>
      {children}
    </section>
  )
}

export const SETTINGS_ROW = 'flex min-h-17 w-full items-center gap-3.5'
