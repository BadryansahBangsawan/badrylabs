import type { Contacts, Locale } from '@badrylabs/contract'
import type { ReactNode } from 'react'
import type { StoryField } from './check'
import { AlertIcon, ArrowIcon, CloseIcon, InstagramIcon, WhatsAppIcon } from './icons'
import type { Attempt } from './story'
import { talkPath, words } from './words'

interface Props {
  locale: Locale
  contacts: Contacts | null
  /** The public key of the Turnstile widget. */
  siteKey: string
  /** Set when a story sent without JavaScript did not go through. */
  attempt: Attempt | null
}

/** Server-rendered only; `client/ngobrol.ts` adds the behaviour to this markup. */
export function Ngobrol({ locale, contacts, siteKey, attempt }: Props) {
  const t = words[locale].talk
  const errorOf = (field: StoryField) => {
    const error = attempt?.errors[field]
    return error && t.errors[error]
  }
  const failure = attempt?.failure && t.failures[attempt.failure]

  return (
    <main className="side talk" lang={locale}>
      <div className="side-ball talk-ball" data-bola />
      <h1>
        {t.heading.map((part, index) => (
          <span key={part}>
            {index > 0 && ' '}
            {part}
          </span>
        ))}
      </h1>
      <form
        className="talk-form"
        method="post"
        action={talkPath[locale]}
        data-ngobrol={locale}
        noValidate
      >
        <Field id="text" label={t.text} error={errorOf('text')}>
          <textarea
            {...control('text', errorOf('text'))}
            defaultValue={attempt?.values.text}
            required
          />
        </Field>
        <Field id="name" label={t.name} error={errorOf('name')}>
          <input
            {...control('name', errorOf('name'))}
            defaultValue={attempt?.values.name}
            autoComplete="name"
            required
          />
        </Field>
        <Field id="contact" label={t.contact} error={errorOf('contact')}>
          <input
            {...control('contact', errorOf('contact'))}
            defaultValue={attempt?.values.contact}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </Field>
        <div className="talk-trap" aria-hidden>
          <label htmlFor="website">{t.trap}</label>
          <input id="website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        {/* `client/turnstile.ts` draws the widget here once the visitor starts on the form. */}
        <div className="talk-check" data-turnstile={siteKey} />
        <div className="talk-alert" role="alert">
          <ErrorLine id="form-error" text={failure} />
        </div>
        <button type="submit" className="side-button">
          <span data-label>{t.send}</span>
          <ArrowIcon />
        </button>
        <p className="talk-privacy">{t.privacy}</p>
      </form>
      {contacts && (
        <div className="talk-links">
          <a className="side-button" href={`https://ig.me/m/${contacts.instagram}`}>
            <InstagramIcon />
            <span className="wide">DM @{contacts.instagram}</span>
            <span className="narrow">Instagram</span>
          </a>
          <a className="side-button" href={`https://wa.me/${contacts.whatsapp}`}>
            <WhatsAppIcon />
            WhatsApp
          </a>
        </div>
      )}
      <a className="talk-close" href={words[locale].home} aria-label={t.close} title={t.close}>
        <CloseIcon />
      </a>
    </main>
  )
}

const control = (id: StoryField, error: string | undefined) => ({
  id,
  name: id,
  'aria-describedby': `${id}-error`,
  'aria-invalid': error ? (true as const) : undefined,
})

interface FieldProps {
  id: StoryField
  label: string
  error: string | undefined
  children: ReactNode
}

function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className="talk-field">
      <label htmlFor={id}>{label}</label>
      {children}
      <ErrorLine id={`${id}-error`} text={error} />
    </div>
  )
}

/** Always in the page, hidden while there is nothing to say. */
function ErrorLine({ id, text }: { id: string; text: string | null | undefined }) {
  return (
    <p className="talk-error" id={id} hidden={!text}>
      <AlertIcon />
      <span>{text}</span>
    </p>
  )
}
