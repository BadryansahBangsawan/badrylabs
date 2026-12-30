import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export const panelActionClass =
  'flex h-[57px] w-full items-center gap-3.5 rounded-lg text-left font-semibold text-body'

export const PanelActionRow = ({ children }: { children: ReactNode }) => (
  <li className="border-line not-first:border-t">{children}</li>
)

export const PanelActionContent = ({ Icon, label }: { Icon: LucideIcon; label: string }) => (
  <>
    <Icon aria-hidden="true" className="size-[19px] shrink-0" />
    <span className="flex-1">{label}</span>
    <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-ink-second" />
  </>
)

/** One thing that can be done with what the panel shows. */
export function PanelAction({
  Icon,
  label,
  danger = false,
  onClick,
}: {
  Icon: LucideIcon
  label: string
  danger?: boolean
  onClick: () => void
}) {
  return (
    <PanelActionRow>
      <button
        type="button"
        onClick={onClick}
        className={`${panelActionClass} ${danger ? 'text-danger' : ''}`}
      >
        <PanelActionContent Icon={Icon} label={label} />
      </button>
    </PanelActionRow>
  )
}
