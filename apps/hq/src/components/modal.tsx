import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'

const SHAPES = {
  /** At the right on a laptop, the whole screen on a phone. */
  panel:
    'h-dvh max-h-dvh w-full bg-page starting:translate-x-8 md:mt-6 md:mr-6 md:ml-auto md:h-fit md:max-h-[calc(100dvh-48px)] md:w-[480px] md:rounded-panel-large md:bg-popover',
  /** In the middle on a laptop, from the bottom on a phone. */
  dialog:
    'mt-auto max-h-[calc(100dvh-48px)] w-full rounded-t-panel-large bg-popover starting:translate-y-8 md:m-auto md:w-[480px] md:rounded-panel-large',
}

/**
 * The browser's own dialog: it keeps the focus inside and gives it back. It is open as long as it
 * is on the page; `onClose` only asks, so a form with unsaved words can stay.
 */
export function Modal({
  shape,
  label,
  alert = false,
  className = '',
  onClose,
  children,
}: {
  shape: keyof typeof SHAPES
  label: string
  /** A question that must be answered: focus starts at the element with `data-first`. */
  alert?: boolean
  className?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-first]')?.focus()
    // Browsers close it by themselves on a second Escape or a back gesture.
    const reopen = () => {
      if (!dialog.isConnected || dialog.open) return
      dialog.showModal()
      close.current()
    }
    dialog.addEventListener('close', reopen)
    return () => {
      dialog.removeEventListener('close', reopen)
      dialog.close()
    }
  }, [])

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape does what a click beside the dialog does.
    <dialog
      ref={ref}
      aria-label={label}
      role={alert ? 'alertdialog' : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className={`max-w-none overflow-y-auto overscroll-contain p-0 text-ink backdrop:bg-[#0c0d0e80] motion-safe:transition-[translate] motion-safe:duration-200 motion-safe:ease-out ${SHAPES[shape]}`}
    >
      <div className={className}>{children}</div>
    </dialog>
  )
}

const pill =
  'press flex h-[54px] items-center justify-center gap-[9px] rounded-full px-[22px] font-semibold text-base aria-disabled:cursor-default'

export const pillClass = {
  main: `${pill} bg-ink text-page aria-disabled:opacity-60`,
  quiet: `${pill} bg-soft text-ink`,
  danger: `${pill} bg-danger-fill text-white aria-disabled:opacity-60`,
}

/** A question with its two answers. The safe one has the focus. */
export function Question({
  title,
  children,
  stay = 'Batal',
  go,
  busy = false,
  danger = false,
  error,
  onStay,
  onGo,
}: {
  title: string
  children: ReactNode
  stay?: string
  go: string
  /** What the button says while it runs; it is locked then. */
  busy?: string | false
  danger?: boolean
  error?: string | undefined
  onStay: () => void
  onGo: () => unknown
}) {
  // `busy` arrives a moment after the press; a double tap is faster.
  const running = useRef(false)
  async function goOnce() {
    if (busy || running.current) return
    running.current = true
    await onGo()
    running.current = false
  }

  return (
    <Modal shape="dialog" alert label={title} onClose={() => !busy && onStay()}>
      <div className="p-5 pt-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-8">
        <h2 className="wrap-anywhere font-semibold text-2xl leading-[31px] tracking-[-0.02em]">
          {title}
        </h2>
        <div className="pt-2 text-body text-ink-second leading-[19px]">{children}</div>
        <Problem>{error}</Problem>
        <div className="flex gap-2.5 pt-6">
          <button
            type="button"
            data-first
            aria-disabled={busy !== false}
            onClick={() => !busy && onStay()}
            className={pillClass.quiet}
          >
            {stay}
          </button>
          <button
            type="button"
            aria-disabled={busy !== false}
            onClick={goOnce}
            className={`${danger ? pillClass.danger : pillClass.main} flex-1`}
          >
            {busy || go}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Always in the page, so screen readers announce the text when it appears. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div role="alert">
      {children && <p className="pt-4 font-semibold text-body text-danger">{children}</p>}
    </div>
  )
}
