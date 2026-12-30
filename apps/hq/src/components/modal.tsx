import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from 'react'
import { Problem } from './field'

const SHAPES = {
  /** At the right on a laptop, the whole screen on a phone. */
  panel:
    'h-dvh max-h-dvh w-full bg-page starting:translate-x-8 md:mt-6 md:mr-6 md:ml-auto md:h-fit md:max-h-[calc(100dvh-48px)] md:w-[480px] md:rounded-panel-large md:bg-popover',
  /** The same with room for numbers side by side. */
  widePanel:
    'h-dvh max-h-dvh w-full bg-page starting:translate-x-8 md:mt-6 md:mr-6 md:ml-auto md:h-fit md:max-h-[calc(100dvh-48px)] md:w-[560px] md:rounded-panel-large md:bg-popover',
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
  describedBy,
  alert = false,
  behind = false,
  className = '',
  onClose,
  children,
}: {
  shape: keyof typeof SHAPES
  label: string
  describedBy?: string
  /** A question that must be answered. */
  alert?: boolean
  /** Another dialog is open over it: on a laptop only that one is seen. */
  behind?: boolean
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
    // Browsers close it by themselves on a second Escape or a back gesture.
    const reopen = () => {
      if (!dialog.isConnected || dialog.open) return
      dialog.showModal()
      close.current()
    }
    dialog.addEventListener('close', reopen)
    // While it is still in the page: only then the focus goes back to where it was.
    return () => {
      dialog.removeEventListener('close', reopen)
      dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      aria-describedby={describedBy}
      role={alert ? 'alertdialog' : undefined}
      onCancel={(event) => {
        event.preventDefault()
        // React hands it on to the dialog this one was opened from, which has to stay.
        if (event.target === event.currentTarget) onClose()
      }}
      // Not on click: marking text and letting go beside the dialog would close it.
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className={`max-w-none overflow-y-auto overscroll-contain p-0 text-ink backdrop:bg-[#0c0d0e80] motion-safe:transition-[translate] motion-safe:duration-200 motion-safe:ease-out ${behind ? 'md:invisible' : 'visible'} ${SHAPES[shape]}`}
    >
      <div className={className}>{children}</div>
    </dialog>
  )
}

/** A title, a sentence and what can be done. `locked` leaves the buttons as the only way out. */
export function Dialog({
  title,
  text,
  alert = false,
  locked = false,
  onClose,
  children,
}: {
  title: string
  text: ReactNode
  alert?: boolean
  locked?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const content = useRef<HTMLDivElement>(null)
  const id = useId()

  // Every step has its own title; a new one starts at its marked button, its first field or itself.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the title is the step.
  useEffect(() => {
    const find = (what: string) => content.current?.querySelector<HTMLElement>(what)
    const first = find('[data-first]') ?? find('input') ?? find('h2')
    first?.focus()
  }, [title])

  return (
    <Modal
      shape="dialog"
      label={title}
      describedBy={id}
      alert={alert}
      onClose={() => !locked && onClose()}
    >
      <div
        ref={content}
        className="flex flex-col gap-6 px-5 pt-2.5 pb-[max(2.5rem,env(safe-area-inset-bottom))] md:p-8"
      >
        <span
          aria-hidden="true"
          className="-mb-1 h-1 w-10 self-center rounded-full bg-neutral md:hidden"
        />
        <div>
          <h2
            tabIndex={-1}
            className="wrap-anywhere font-semibold text-2xl leading-8 tracking-[-0.02em] outline-none"
          >
            {title}
          </h2>
          <div id={id} className="pt-2 text-body text-ink-second leading-[19px]">
            {text}
          </div>
        </div>
        {children}
      </div>
    </Modal>
  )
}

const pill =
  'press flex h-[54px] items-center justify-center gap-[9px] rounded-full px-[22px] font-semibold text-base'

export const pillClass = {
  main: `${pill} bg-ink text-page aria-disabled:opacity-60`,
  quiet: `${pill} bg-soft text-ink aria-disabled:opacity-60`,
  danger: `${pill} bg-danger-fill text-white aria-disabled:opacity-60`,
}

/** Keeps its focus while busy: a disabled button would drop it. */
export function DialogButton({
  kind,
  busy = false,
  onClick,
  ...button
}: Omit<ComponentProps<'button'>, 'className'> & {
  kind: keyof typeof pillClass
  busy?: boolean
}) {
  return (
    <button
      type="button"
      {...button}
      aria-disabled={busy}
      onClick={busy ? undefined : onClick}
      className={`${pillClass[kind]} ${kind === 'quiet' ? 'shrink-0' : 'min-w-0 flex-1'} ${busy ? 'cursor-progress' : ''}`}
    />
  )
}

export const DialogButtons = ({ children }: { children: ReactNode }) => (
  <div className="flex gap-2.5">{children}</div>
)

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
  error?: string | null | undefined
  onStay: () => void
  onGo: () => unknown
}) {
  // `busy` arrives a moment after the press; a double tap is faster.
  const running = useRef(false)
  async function goOnce() {
    if (running.current) return
    running.current = true
    await onGo()
    running.current = false
  }

  return (
    <Dialog alert title={title} text={children} locked={busy !== false} onClose={onStay}>
      <Problem>{error}</Problem>
      <DialogButtons>
        <DialogButton kind="quiet" data-first busy={busy !== false} onClick={onStay}>
          {stay}
        </DialogButton>
        <DialogButton kind={danger ? 'danger' : 'main'} busy={busy !== false} onClick={goOnce}>
          {busy || go}
        </DialogButton>
      </DialogButtons>
    </Dialog>
  )
}
