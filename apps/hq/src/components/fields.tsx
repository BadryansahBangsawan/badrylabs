import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import { type ComponentProps, type ReactNode, useId, useState } from 'react'

/** Always in the page, so a screen reader says the text when it appears; empty it takes no room. */
export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div role="alert" id={id} className="empty:absolute">
      {children && (
        <p className="flex gap-[7px] pt-2 font-semibold text-[13px] text-danger leading-[17px]">
          <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
          {children}
        </p>
      )}
    </div>
  )
}

interface Props extends Omit<ComponentProps<'input'>, 'id' | 'className'> {
  label: string
  error?: string | null
}

const look = (error: string | null | undefined) =>
  `h-14 w-full rounded-field border-2 bg-soft px-4 text-body outline-none focus:border-ink pointer-coarse:text-base ${error ? 'border-danger' : 'border-transparent'}`

export function TextField({ label, error, ...input }: Props) {
  const id = useId()
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="block pb-2 font-semibold text-[13px] leading-[17px]">
        {label}
      </label>
      <input
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-error`}
        className={look(error)}
      />
      <Problem id={`${id}-error`}>{error}</Problem>
    </div>
  )
}

export function PasswordField({ label, error, ...input }: Props) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const name = visible ? `Sembunyikan ${label.toLowerCase()}` : `Lihat ${label.toLowerCase()}`
  const Icon = visible ? EyeOff : Eye
  return (
    <div>
      <label htmlFor={id} className="block pb-2 font-semibold text-[13px] leading-[17px]">
        {label}
      </label>
      <div className="relative">
        <input
          autoCapitalize="none"
          spellCheck={false}
          {...input}
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-error`}
          className={`${look(error)} pr-[54px]`}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={name}
          title={name}
          className="absolute top-1.5 right-1.5 grid size-11 place-items-center rounded-logo text-ink-second"
        >
          <Icon aria-hidden="true" className="size-[18px]" />
        </button>
      </div>
      <Problem id={`${id}-error`}>{error}</Problem>
    </div>
  )
}

export const CODE_LENGTH = 6
const BOXES = Array.from({ length: CODE_LENGTH }, (_, index) => index)

/** Six boxes drawn by one real field, so pasting and filling in from the phone just work. */
export function CodeField({
  value,
  error,
  onChange,
}: {
  value: string
  error?: string | null
  onChange: (code: string) => void
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block pb-2 font-semibold text-[13px] leading-[17px]">
        Kode autentikator
      </label>
      <div className="relative grid grid-cols-6 gap-2">
        <input
          id={id}
          name="totp"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-error`}
          onChange={(event) =>
            onChange(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))
          }
          // Typing and backspace always work at the end, where the marked box is.
          onSelect={({ currentTarget: field }) => {
            const end = field.value.length
            if (field.selectionStart !== field.selectionEnd || field.selectionEnd === end) return
            field.setSelectionRange(end, end)
          }}
          className="peer absolute inset-0 z-1 w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
        />
        {BOXES.map((index) => (
          <span
            key={index}
            aria-hidden="true"
            className={`grid h-14 place-items-center rounded-[18px] border-2 bg-soft font-semibold text-[22px] ${error ? 'border-danger' : 'border-transparent'} ${index === Math.min(value.length, CODE_LENGTH - 1) ? 'peer-focus:border-ink' : ''}`}
          >
            {value[index]}
          </span>
        ))}
      </div>
      <Problem id={`${id}-error`}>{error}</Problem>
    </div>
  )
}
