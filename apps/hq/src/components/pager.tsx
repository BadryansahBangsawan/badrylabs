import { Link } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatCount } from '../lib/format'

/** Which rows are shown and the way to the ones before and after. `param` is the page in the address. */
export function Pager({
  page,
  size,
  total,
  param,
  onTurn,
}: {
  page: number
  size: number
  total: number
  param: 'page' | 'hal' | 'lembar'
  /** Another page is asked for. */
  onTurn?: () => void
}) {
  const last = Math.max(1, Math.ceil(total / size))
  const from = (page - 1) * size + 1
  const to = Math.min(total, page * size)
  const steps = [
    { to: page - 1, label: 'Halaman sebelumnya', Icon: ChevronLeft },
    { to: page + 1, label: 'Halaman berikutnya', Icon: ChevronRight },
  ]
  return (
    <div className="flex items-center justify-between pt-3 text-ink-second text-sm">
      <span>
        {from <= to && `${formatCount(from)}–${formatCount(to)} dari ${formatCount(total)}`}
      </span>
      <span className="flex gap-2">
        {steps.map(({ to: next, label, Icon }) => {
          const off = next < 1 || next > Math.max(last, page - 1)
          const look = 'press grid size-11 place-items-center rounded-full bg-soft'
          return off ? (
            <span key={label} aria-hidden="true" className={`${look} opacity-50`}>
              <Icon className="size-[18px]" />
            </span>
          ) : (
            <Link
              key={label}
              to="."
              search={(prev) => ({ ...prev, [param]: next > 1 ? next : undefined })}
              resetScroll={false}
              onClick={onTurn}
              replace
              aria-label={label}
              title={label}
              className={`${look} text-ink`}
            >
              <Icon aria-hidden="true" className="size-[18px]" />
            </Link>
          )
        })}
      </span>
    </div>
  )
}
