import { type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useRef } from 'react'

/**
 * A question in the middle of a laptop and at the bottom of a phone. The browser keeps the focus
 * inside and gives it back afterwards. `locked` leaves the buttons as the only way out.
 */
export function Dialog({
  title,
  text,
  locked = false,
  onClose,
  children,
}: {
  title: string
  text: ReactNode
  locked?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    // While it is still in the page: only then the focus goes back to where it was.
    return () => element?.close()
  }, [])

  // Every step has its own title; a new one starts at its first field.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the title is the step.
  useEffect(() => {
    const field: RefObject<HTMLElement | null> = {
      current: dialog.current?.querySelector('input') ?? heading.current,
    }
    field.current?.focus()
  }, [title])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault()
        if (!locked) onClose()
      }}
      onPointerDown={(event) => {
        if (event.target === dialog.current && !locked) onClose()
      }}
      className="sheet m-auto w-full max-w-120 rounded-panel-large bg-popover text-ink backdrop:bg-[rgb(12_13_14/50%)] max-md:mb-0 max-md:max-w-none max-md:rounded-b-none"
    >
      <div className="flex flex-col gap-6 px-5 pt-2.5 pb-[max(2.5rem,env(safe-area-inset-bottom))] md:p-8">
        <span
          aria-hidden="true"
          className="-mb-1 h-1 w-10 self-center rounded-full bg-neutral md:hidden"
        />
        <div>
          <h2
            ref={heading}
            id={`${id}-title`}
            tabIndex={-1}
            className="wrap-anywhere font-semibold text-2xl leading-8 tracking-[-0.5px] outline-none"
          >
            {title}
          </h2>
          <p id={`${id}-text`} className="pt-2 text-body text-ink-second leading-[19px]">
            {text}
          </p>
        </div>
        {children}
      </div>
    </dialog>
  )
}

const KINDS = {
  main: 'bg-ink text-page',
  danger: 'bg-danger-fill text-white',
  quiet: 'bg-soft',
}

/** Keeps its focus while busy: a disabled button would drop it. */
export function DialogButton({
  kind,
  type = 'button',
  busy = false,
  onClick,
  children,
}: {
  kind: keyof typeof KINDS
  type?: 'button' | 'submit'
  busy?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type={type}
      aria-disabled={busy}
      onClick={busy ? undefined : onClick}
      className={`press h-[54px] rounded-full px-[22px] font-semibold text-body ${KINDS[kind]} ${kind === 'quiet' ? 'shrink-0' : 'min-w-0 flex-1'} ${busy ? 'cursor-progress opacity-60' : ''}`}
    >
      {children}
    </button>
  )
}

export const DialogButtons = ({ children }: { children: ReactNode }) => (
  <div className="flex gap-2.5">{children}</div>
)
