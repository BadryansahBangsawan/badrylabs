/**
 * The Turnstile widget of the form. Its script comes from Cloudflare only once the visitor starts
 * to fill in the form, so the page itself stays as light as it was.
 *
 * https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
 * https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/
 */
import type { Locale } from '@badrylabs/contract'

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
/** How long a send waits for a token. A visitor who is asked to click is not hurried. */
const WAIT_MS = 10_000
/** The narrowest box the `flexible` size fits in. */
const FLEXIBLE_MIN = 300

interface Turnstile {
  render(box: HTMLElement, options: Record<string, unknown>): string | undefined
  reset(widget: string): void
}

export function botCheck(box: HTMLElement, locale: Locale) {
  const api = () => (window as { turnstile?: Turnstile }).turnstile
  let widget: string | undefined
  let loading = false
  let failed = false
  let token = ''
  let settle: ((token: string) => void) | undefined
  let timer: number | undefined

  /** Ends the wait of a send, with '' when there will be no token. */
  function answer(value: string) {
    window.clearTimeout(timer)
    settle?.(value)
    settle = undefined
  }

  function lose() {
    failed = true
    token = ''
    answer('')
  }

  /** A token works once: after a send, a new one is asked for. */
  function again() {
    token = ''
    failed = false
    if (widget !== undefined) api()?.reset(widget)
  }

  function draw() {
    // The box itself is out of the grid and has no width yet: the form's is what it will get.
    const form = box.parentElement as HTMLElement
    const { paddingLeft, paddingRight } = getComputedStyle(form)
    const room = form.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight)
    widget = api()?.render(box, {
      sitekey: box.dataset.turnstile,
      language: locale,
      // The form is a white card.
      theme: 'light',
      size: room >= FLEXIBLE_MIN ? 'flexible' : 'compact',
      // Shows itself only when the visitor has to do something.
      appearance: 'interaction-only',
      'refresh-expired': 'auto',
      callback: (value: string) => {
        token = value
        failed = false
        answer(value)
      },
      'expired-callback': () => {
        token = ''
      },
      'error-callback': () => {
        lose()
        // Handled: the widget retries by itself and logs nothing.
        return true
      },
      'unsupported-callback': lose,
      // The visitor did not click in time.
      'timeout-callback': () => {
        answer('')
        again()
      },
      'before-interactive-callback': () => {
        window.clearTimeout(timer)
        box.dataset.open = ''
      },
      'after-interactive-callback': () => {
        delete box.dataset.open
      },
    })
    if (widget === undefined) lose()
  }

  function load() {
    if (loading || widget !== undefined) return
    loading = true
    const script = document.createElement('script')
    script.src = SCRIPT
    script.onload = () => {
      loading = false
      draw()
    }
    // Blocked or offline: the next try asks for the script again.
    script.onerror = () => {
      loading = false
      script.remove()
      lose()
    }
    document.head.appendChild(script)
  }

  return {
    load,
    again,
    /** The token to send, or '' when the check cannot be had. */
    token(): Promise<string> {
      if (token) return Promise.resolve(token)
      return new Promise((resolve) => {
        settle = resolve
        timer = window.setTimeout(() => answer(''), WAIT_MS)
        if (failed) again()
        load()
      })
    },
  }
}
