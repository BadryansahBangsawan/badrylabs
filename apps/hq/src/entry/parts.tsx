import type { ComponentProps, ReactNode, Ref } from 'react'
import { tooOften } from '../lib/format'
import type { SignInFailure } from './auth-client'

/** The line under both screens: drawn, not data. Heights on the 1440 by 290 canvas of the design. */
const HEIGHTS = [
  149.9, 133.4, 125.2, 116.9, 125.2, 174.6, 240.5, 125.2, 108.7, 158.1, 100.4, 92.2, 166.4, 232.3,
  108.7, 83.9, 75.7, 92.2, 83.9, 149.9, 224.1, 92.2, 67.5, 75.7, 59.2, 92.2, 174.6, 215.8, 51, 34.5,
]
const STEP = 1440 / (HEIGHTS.length - 1)
const LINE = HEIGHTS.map((y, i) => {
  if (i === 0) return `M0 ${y}`
  const middle = ((i - 0.5) * STEP).toFixed(1)
  return `C${middle} ${HEIGHTS[i - 1]} ${middle} ${y} ${(i * STEP).toFixed(1)} ${y}`
}).join('')

export function EntryFrame({
  title,
  note,
  children,
}: {
  title: string
  /** Why this screen came by itself. */
  note?: string | undefined
  children: ReactNode
}) {
  return (
    <main className="entry">
      <div className="entry-body">
        <h1>{title}</h1>
        {note && <p className="entry-note">{note}</p>}
        {children}
      </div>
      <svg className="entry-line" viewBox="0 0 1440 290" preserveAspectRatio="none" aria-hidden>
        <path className="entry-area" d={`${LINE}V290H0Z`} />
        <path className="entry-stroke" d={LINE} />
      </svg>
    </main>
  )
}

interface FieldProps extends ComponentProps<'input'> {
  id: string
  label: string
  error?: string | undefined
  ref?: Ref<HTMLInputElement>
  /** A control inside the field, at its right end. */
  end?: ReactNode
}

export function Field({ id, label, error, end, ...input }: FieldProps) {
  return (
    <div className="entry-field">
      <label htmlFor={id}>{label}</label>
      <div className="entry-input">
        <input {...input} {...errorProps(id, error)} id={id} />
        {end}
      </div>
      <FieldError id={id} error={error} />
    </div>
  )
}

export const errorProps = (id: string, error: string | undefined) =>
  error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {}

export function FieldError({ id, error }: { id: string; error: string | undefined }) {
  if (!error) return null
  return (
    <p className="entry-error" id={`${id}-error`}>
      <AlertIcon />
      {error}
    </p>
  )
}

/** Always in the page, so screen readers announce the text when it appears. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <div role="alert">
      {children && (
        <p className="entry-error">
          <AlertIcon />
          <span>{children}</span>
        </p>
      )}
    </div>
  )
}

/** Keeps its focus while locked: a disabled button would drop it. */
export function Submit({ busy, children }: { busy: string | false; children: string }) {
  return (
    <button type="submit" className="entry-submit" aria-disabled={busy !== false}>
      {busy || children}
    </button>
  )
}

/** What went wrong with the attempt as a whole; a wrong password or code belongs at its field. */
export function failureText(failure: Exclude<SignInFailure, { reason: 'wrong' | 'expired' }>) {
  switch (failure.reason) {
    case 'rate_limited':
      return tooOften(failure.seconds)
    case 'refused':
      return failure.message
    case 'offline':
      return 'Kamu lagi offline. Sambungin internet, lalu coba lagi.'
    case 'server':
      return 'Server nggak menjawab. Coba lagi.'
  }
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" className="entry-icon" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4m0 4h.01" />
    </svg>
  )
}
