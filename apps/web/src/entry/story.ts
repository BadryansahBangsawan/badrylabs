/** Takes the form of `ngobrol`, sent by the browser itself or by `client/ngobrol.ts`. */
import type { ApiError, ErrorCode, Locale } from '@badrylabs/contract'
import { checkStory, cleanStory, STORY_FIELDS, type StoryErrors, type StoryValues } from './check'
import type { SendStory } from './source'
import { type SendFailure, sentPath, words } from './words'

/** A story that did not go through, to draw the form again with every word in it. */
export interface Attempt {
  values: StoryValues
  errors: StoryErrors
  failure: SendFailure | null
}

const STATUS: Partial<Record<ErrorCode, number>> = {
  invalid_request: 400,
  bot_check_failed: 403,
  rate_limited: 429,
  app_unavailable: 503,
}

const COOKIE = 'kontak'
const COOKIE_SECONDS = 600

export async function receiveStory<Drawn>(
  request: Request,
  locale: Locale,
  send: SendStory,
  drawAgain: (attempt: Attempt) => Drawn | Promise<Drawn>,
): Promise<Response | Drawn> {
  const form = await request.formData()
  const read = (name: string) => {
    const value = form.get(name)
    return typeof value === 'string' ? value : ''
  }
  const byScript = request.headers.get('accept')?.includes('application/json') ?? false
  const values = cleanStory({
    text: read('text'),
    name: read('name'),
    contact: read('contact'),
  })

  const refuse = (error: ApiError['error'], errors: StoryErrors, failure: SendFailure | null) =>
    byScript
      ? Response.json({ error } satisfies ApiError, {
          status: STATUS[error.code] ?? 500,
          headers: { 'cache-control': 'no-store' },
        })
      : drawAgain({ values, errors, failure })

  const errors = checkStory(values)
  const field = STORY_FIELDS.find((name) => errors[name])
  const wrong = field && errors[field]
  if (wrong) {
    const message = words.id.talk.errors[wrong]
    return refuse({ code: 'invalid_request', message, field }, errors, null)
  }

  // Without JavaScript there is no token, so hq is not asked: the answer can only be no.
  const turnstileToken = read('cf-turnstile-response')
  if (!turnstileToken) {
    const message = words.id.talk.failures.bot_check_failed
    return refuse({ code: 'bot_check_failed', message }, {}, 'bot_check_failed')
  }

  const answer = await send(
    {
      ...values,
      locale,
      turnstileToken,
      website: read('website').slice(0, 200),
    },
    await storyKey(values),
  )
  if ('error' in answer) return refuse(answer.error, {}, toFailure(answer.error.code))

  const headers = new Headers({
    'cache-control': 'no-store',
    'set-cookie': `${COOKIE}=${encodeURIComponent(values.contact)}; Path=${sentPath[locale]}; Max-Age=${COOKIE_SECONDS}; HttpOnly; Secure; SameSite=Lax`,
  })
  if (byScript) return Response.json(answer, { status: 201, headers })
  headers.set('location', sentPath[locale])
  return new Response(null, { status: 303, headers })
}

export function toFailure(code: unknown): SendFailure {
  return code === 'rate_limited' || code === 'bot_check_failed' ? code : 'server'
}

/** The visitor's own contact on the sent page. A cookie, so it never shows up in an address or log. */
export function readSentContact(request: Request): string | null {
  const cookies = request.headers.get('cookie')?.split('; ') ?? []
  const value = cookies.find((cookie) => cookie.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  if (!value) return null
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

/** The same story gives the same key, so a double send arrives once, also without JavaScript. */
async function storyKey({ text, name, contact }: StoryValues): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify([text, name, contact]))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
