import { ArrowLeft, X } from 'lucide-react'
import type { ReactNode } from 'react'

/** The top of a panel: on a phone a way back and its title, on a laptop its subject and a cross. */
export function PanelHead({
  title,
  subject,
  onClose,
}: {
  title: string
  subject: ReactNode
  onClose: () => void
}) {
  const round = 'press size-11 shrink-0 place-items-center rounded-full bg-soft'
  return (
    <>
      <div className="grid h-11 grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 md:hidden">
        <button
          type="button"
          aria-label="Kembali"
          onClick={onClose}
          className={`${round} -ml-1 grid`}
        >
          <ArrowLeft aria-hidden="true" className="size-[19px]" />
        </button>
        <h2 className="truncate text-center font-semibold text-base">{title}</h2>
      </div>
      <div className="hidden items-center justify-between gap-3 md:flex">
        {subject}
        <button
          type="button"
          aria-label="Tutup"
          title="Tutup"
          onClick={onClose}
          className={`${round} grid`}
        >
          <X aria-hidden="true" className="size-[19px]" />
        </button>
      </div>
    </>
  )
}
