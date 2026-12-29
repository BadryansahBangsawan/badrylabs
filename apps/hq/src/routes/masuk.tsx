import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useRef, useState } from 'react'
import { skipWhenSignedIn } from '../data/gate'
import { signIn } from '../entry/auth-client'
import entryCss from '../entry/entry.css?url'
import { EntryFrame, Field, FormError, failureText, Submit } from '../entry/parts'
import { readEntrySearch } from '../lib/way-back'

export const Route = createFileRoute('/masuk')({
  validateSearch: readEntrySearch,
  beforeLoad: skipWhenSignedIn,
  head: () => ({
    meta: [{ title: 'Masuk · badry.labs hq' }],
    links: [{ rel: 'stylesheet', href: entryCss }],
  }),
  component: Masuk,
})

interface Errors {
  email?: string
  password?: string
  form?: string
}

function check(email: string, password: string): Errors {
  const errors: Errors = {}
  if (!email) errors.email = 'Emailnya belum diisi'
  else if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Emailnya belum lengkap'
  if (!password) errors.password = 'Kata sandinya belum diisi'
  return errors
}

function Masuk() {
  const navigate = useNavigate()
  const { ke, alasan } = Route.useSearch()
  const emailInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  /** Set in the same tick as the tap; state alone would let a double tap through. */
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
  const [errors, setErrors] = useState<Errors>({})

  function show(next: Errors) {
    setErrors(next)
    if (next.email) emailInput.current?.focus()
    else if (next.password) passwordInput.current?.focus()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked.current) return
    // Read from the fields: password managers can fill them without telling React.
    const email = emailInput.current?.value.trim() ?? ''
    const password = passwordInput.current?.value ?? ''
    const missing = check(email, password)
    if (missing.email || missing.password) return show(missing)

    locked.current = true
    setBusy(true)
    setErrors({})
    const result = await signIn(email, password)
    if (result.ok) {
      if (result.next === 'code') await navigate({ to: '/kode-masuk', search: { ke } })
      else window.location.assign(ke ?? '/')
      return
    }
    locked.current = false
    setBusy(false)
    if (result.reason === 'wrong' || result.reason === 'expired') {
      show({ password: 'Email atau kata sandinya salah' })
    } else {
      show({ form: failureText(result) })
    }
  }

  const clear = (field: keyof Errors) => () => setErrors(({ [field]: _, ...rest }) => rest)

  return (
    <EntryFrame title="badry.labs" note={alasan && 'Sesi kamu habis. Masuk lagi, ya.'}>
      {/* `post` keeps the password out of the address bar when the page is not ready yet. */}
      <form method="post" onSubmit={submit} noValidate>
        <Field
          ref={emailInput}
          id="email"
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nama@email.com"
          required
          error={errors.email}
          onChange={clear('email')}
        />
        <Field
          ref={passwordInput}
          id="password"
          name="password"
          label="Kata sandi"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          required
          error={errors.password}
          onChange={clear('password')}
          end={
            <button
              type="button"
              className="entry-eye"
              aria-label={visible ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              title={visible ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              onClick={() => setVisible(!visible)}
            >
              <EyeIcon crossed={visible} />
            </button>
          }
        />
        <FormError>{errors.form}</FormError>
        <Submit busy={busy && 'Lagi masuk…'}>Masuk</Submit>
      </form>
    </EntryFrame>
  )
}

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" className="entry-icon" aria-hidden>
      <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="m3 3 18 18" />}
    </svg>
  )
}
