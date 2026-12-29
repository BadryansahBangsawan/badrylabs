/** Behaviour of the `ngobrol` form. Without this file the form still posts and answers by itself. */
import type { ApiError, Locale } from '@badrylabs/contract'
import { checkStory, cleanStory, STORY_FIELDS, type StoryField } from '../entry/check'
import { type SendFailure, sentPath, words } from '../entry/words'
import { botCheck } from './turnstile'

const DRAFT = 'ngobrol'
const TIMEOUT_MS = 15_000

const form = document.querySelector<HTMLFormElement>('form[data-ngobrol]')
if (form) attach(form)

function attach(form: HTMLFormElement) {
  const locale: Locale = form.dataset.ngobrol === 'en' ? 'en' : 'id'
  const t = words[locale].talk
  const fields = Object.fromEntries(
    STORY_FIELDS.map((name) => [name, form.elements.namedItem(name)]),
  ) as Record<StoryField, HTMLInputElement | HTMLTextAreaElement>
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')
  const label = form.querySelector('[data-label]')
  let sending = false
  const check = botCheck(form.querySelector('[data-turnstile]') as HTMLElement, locale)
  form.addEventListener('focusin', check.load)
  form.addEventListener('input', check.load)

  const values = () =>
    cleanStory({
      text: fields.text.value,
      name: fields.name.value,
      contact: fields.contact.value,
    })

  function say(id: string, message: string | undefined) {
    const line = document.getElementById(`${id}-error`)
    const text = line?.querySelector('span')
    if (!line || !text) return
    text.textContent = message ?? ''
    line.hidden = !message
  }

  function mark(name: StoryField, message: string | undefined) {
    say(name, message)
    if (message) fields[name].setAttribute('aria-invalid', 'true')
    else fields[name].removeAttribute('aria-invalid')
  }

  function lock(on: boolean) {
    sending = on
    button?.setAttribute('aria-disabled', String(on))
    if (label) label.textContent = on ? t.sending : t.send
  }

  function fail(failure: SendFailure) {
    say('form', t.failures[failure])
    form.removeAttribute('data-shake')
    // Reading a size makes the browser notice the removal, so the shake runs again.
    void form.offsetWidth
    form.setAttribute('data-shake', '')
  }

  // The draft lives as long as the tab.
  const draft = readDraft()
  for (const name of STORY_FIELDS) {
    const field = fields[name]
    if (!field.value) field.value = draft[name] ?? ''
    field.addEventListener('input', () => {
      mark(name, undefined)
      saveDraft({ text: fields.text.value, name: fields.name.value, contact: fields.contact.value })
    })
    field.addEventListener('blur', () => {
      const error = field.value.trim() && checkStory(values())[name]
      if (error) mark(name, t.errors[error])
    })
  }

  const showConnection = () => say('form', navigator.onLine ? undefined : t.failures.offline)
  window.addEventListener('offline', showConnection)
  window.addEventListener('online', showConnection)
  if (!navigator.onLine) showConnection()

  // Back from the sent page can bring this one back as it was left, still locked.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    form.closest('main')?.removeAttribute('data-pulang')
    lock(false)
    check.again()
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (sending) return
    const errors = checkStory(values())
    for (const name of STORY_FIELDS) {
      const error = errors[name]
      mark(name, error && t.errors[error])
    }
    const first = STORY_FIELDS.find((name) => errors[name])
    if (first) return fields[first].focus()
    if (!navigator.onLine) return fail('offline')

    lock(true)
    say('form', undefined)
    const token = await check.token()
    if (!token) {
      lock(false)
      return fail(navigator.onLine ? 'bot_check_failed' : 'offline')
    }
    const failure = await send(form, token)
    if (failure) {
      check.again()
      lock(false)
      return fail(failure)
    }
    saveDraft({})
    form.reset()
    leave(() => window.location.assign(sentPath[locale]))
  })

  // Closing goes back to where the visitor was, when that was a page of this site.
  document.querySelector('.talk-close')?.addEventListener('click', (event) => {
    if (!document.referrer.startsWith(`${window.location.origin}/`)) return
    event.preventDefault()
    leave(() => window.history.back())
  })
}

/** Only the ember is left when the page shrinks to the ball, so the words go first. */
function leave(go: () => void) {
  if (!document.documentElement.classList.contains('gerak')) return go()
  form?.closest('main')?.setAttribute('data-pulang', '')
  setTimeout(go, 110)
}

async function send(form: HTMLFormElement, token: string): Promise<SendFailure | null> {
  const body = new FormData(form)
  body.set('cf-turnstile-response', token)
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.ok) return null
    const answer = (await response.json().catch(() => null)) as Partial<ApiError> | null
    const code = answer?.error?.code
    return code === 'rate_limited' || code === 'bot_check_failed' ? code : 'server'
  } catch {
    return navigator.onLine ? 'server' : 'offline'
  }
}

type Draft = Partial<Record<StoryField, string>>

/** Storage can be switched off in the browser; the form then simply forgets. */
function readDraft(): Draft {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}')
  } catch {
    return {}
  }
}

function saveDraft(draft: Draft) {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify(draft))
  } catch {}
}
