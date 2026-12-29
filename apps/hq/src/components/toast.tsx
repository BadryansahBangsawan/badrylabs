import { X } from 'lucide-react'
import { useEffect, useState } from 'react'

export interface Notice {
  text: string
  /** Something went wrong: it stays until it is closed. */
  failed?: boolean
  undo?: () => void
}

const SHOWN_MS = 8000

/** One line above the dock that says what just happened. */
export function Toast({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!notice || notice.failed || held) return
    const timer = setTimeout(onClose, SHOWN_MS)
    return () => clearTimeout(timer)
  }, [notice, held, onClose])

  function close() {
    // The line disappears under the pointer or the focus without telling.
    setHeld(false)
    onClose()
  }

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+74px)] z-20 flex justify-center px-4 md:bottom-[90px]"
    >
      {notice && (
        // biome-ignore lint/a11y/noStaticElementInteractions: only keeps the line while it is read.
        <div
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className="pointer-events-auto flex min-h-[54px] items-center gap-1 rounded-[27px] bg-dock py-1 pr-1.5 pl-[22px] text-body text-white"
        >
          <span className="pr-2">{notice.text}</span>
          {notice.undo && (
            <button
              type="button"
              onClick={() => {
                notice.undo?.()
                close()
              }}
              className="press h-11 rounded-full px-3 font-semibold outline-white"
            >
              Urungkan
            </button>
          )}
          <button
            type="button"
            aria-label="Tutup"
            title="Tutup"
            onClick={close}
            className="press grid size-11 shrink-0 place-items-center rounded-full outline-white"
          >
            <X aria-hidden="true" className="size-[18px]" />
          </button>
        </div>
      )}
    </div>
  )
}
