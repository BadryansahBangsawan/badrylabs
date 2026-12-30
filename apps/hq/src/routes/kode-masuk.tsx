import { createFileRoute, Link } from '@tanstack/react-router'
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { skipWhenSignedIn } from '../data/gate'
import { verifyCode, verifyRecoveryCode } from '../entry/auth-client'
import entryCss from '../entry/entry.css?url'
import {
  EntryFrame,
  errorProps,
  Field,
  FieldError,
  FormError,
  failureText,
  Submit,
} from '../entry/parts'
import { readWayBack } from '../lib/way-back'

const LENGTH = 6
const BOXES = Array.from({ length: LENGTH }, (_, index) => index)

export const Route = createFileRoute('/kode-masuk')({
  validateSearch: (search): { cara?: 'pemulihan'; ke?: string } => ({
    cara: search.cara === 'pemulihan' ? 'pemulihan' : undefined,
    ke: readWayBack(search.ke),
  }),
  beforeLoad: skipWhenSignedIn,
  head: () => ({
    meta: [{ title: 'Kode masuk · badry.labs hq' }],
    links: [{ rel: 'stylesheet', href: entryCss }],
  }),
  component: KodeMasuk,
})

function KodeMasuk() {
  const recovery = Route.useSearch().cara === 'pemulihan'
  // The key starts each way with an empty field and no error.
  return <CodeForm key={String(recovery)} recovery={recovery} />
}

function CodeForm({ recovery }: { recovery: boolean }) {
  const { ke } = Route.useSearch()
  const input = useRef<HTMLInputElement>(null)
  /** Set in the same tick as the tap; state alone would let a double tap through. */
  const locked = useRef(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [codeError, setCodeError] = useState<string>()
  const [formError, setFormError] = useState<ReactNode>()

  useEffect(() => input.current?.focus(), [])

  function change(value: string) {
    // Pasted codes come as "407 123" or "407-123".
    setCode(recovery ? value : value.replace(/\D/g, '').slice(0, LENGTH))
    setCodeError(undefined)
  }

  function reject(message: string) {
    setCodeError(message)
    input.current?.focus()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked.current) return
    const value = code.trim()
    if (!value) return reject('Kodenya belum diisi')
    if (!recovery && value.length < LENGTH) return reject('Kodenya harus 6 angka')

    locked.current = true
    setBusy(true)
    setCodeError(undefined)
    setFormError(undefined)
    const result = await (recovery ? verifyRecoveryCode(value) : verifyCode(value))
    if (result.ok) return window.location.assign(ke ?? '/')

    locked.current = false
    setBusy(false)
    if (result.reason === 'wrong') {
      reject(recovery ? 'Kodenya salah atau sudah dipakai' : 'Kodenya salah atau sudah lewat')
    } else if (result.reason === 'expired') {
      setFormError(
        <>
          Kelamaan.{' '}
          <Link to="/masuk" search={{ ke }}>
            Masuk lagi
          </Link>
        </>,
      )
    } else {
      setFormError(failureText(result))
    }
  }

  const title = recovery ? 'Kode pemulihan' : 'Kode autentikator'
  return (
    <EntryFrame title={title}>
      <form method="post" onSubmit={submit} noValidate>
        {recovery ? (
          <Field
            ref={input}
            id="code"
            name="code"
            label="Salah satu kode yang kamu simpan"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={code}
            error={codeError}
            onChange={(event) => change(event.target.value)}
          />
        ) : (
          <div className="entry-field">
            <div className="entry-code">
              <input
                ref={input}
                className="entry-code-input"
                id="code"
                name="code"
                aria-label="Kode 6 angka"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                {...errorProps('code', codeError)}
                onChange={(event) => change(event.target.value)}
                // Typing and backspace always work at the end, where the marked box is.
                onSelect={({ currentTarget: field }) => {
                  const end = field.value.length
                  if (field.selectionStart !== field.selectionEnd) return
                  if (field.selectionEnd !== end) field.setSelectionRange(end, end)
                }}
              />
              {BOXES.map((index) => (
                <span
                  key={index}
                  className="entry-digit"
                  data-next={index === Math.min(code.length, LENGTH - 1) || undefined}
                  aria-hidden
                >
                  {code[index]}
                </span>
              ))}
            </div>
            <FieldError id="code" error={codeError} />
          </div>
        )}
        <FormError>{formError}</FormError>
        <Submit busy={busy && 'Lagi dicek…'}>Lanjut</Submit>
      </form>
      <Link
        to="/kode-masuk"
        search={recovery ? { ke } : { ke, cara: 'pemulihan' }}
        className="entry-other"
      >
        {recovery ? 'Pakai kode autentikator' : 'Pakai kode pemulihan'}
      </Link>
    </EntryFrame>
  )
}
