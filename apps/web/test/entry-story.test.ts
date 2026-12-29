import { ApiError, PublicStory } from '@badrylabs/contract'
import { describe, expect, it, vi } from 'vitest'
import { checkStory, cleanStory } from '../src/entry/check'
import type { SendStory } from '../src/entry/source'
import { type Attempt, readSentContact, receiveStory } from '../src/entry/story'

const good = { text: 'Aplikasi stok buat toko.', name: 'Rina Lestari', contact: 'rina@contoh.id' }

function post(values: Record<string, string>, accept = 'text/html') {
  return new Request('https://example.com/ngobrol', {
    method: 'POST',
    headers: { accept },
    body: new URLSearchParams({ 'cf-turnstile-response': 'token', ...values }),
  })
}

const arrives = () => vi.fn<SendStory>(async () => ({ id: 'sty_1' }))
const drawn = (attempt: Attempt) => Response.json(attempt)

describe('the rules of the form', () => {
  const contacts = [
    ...['rina@contoh.id', 'a.b+c@d.co', "o'x@contoh.id", 'rina@contoh', 'rina@', '@contoh.id'],
    ...['a..b@contoh.id', '.a@contoh.id', `${'a'.repeat(120)}@contoh.id`, 'rina', 'a b@contoh.id'],
    ...['0812-34', '081234567890', '+62 812-3456-7890', '6281234567890', '+', '0812 abc 34567'],
    ...['1'.repeat(19), '1'.repeat(20), '', '-08123456789'],
  ]
  const stories = [
    ...contacts.map((contact) => ({ ...good, contact })),
    ...[9, 10, 2000, 2001].map((length) => ({ ...good, text: 'a'.repeat(length) })),
    ...[0, 1, 80, 81].map((length) => ({ ...good, name: 'a'.repeat(length) })),
  ]

  it.each(stories)('agree with the contract on %j', (story) => {
    const contract = PublicStory.safeParse({ ...story, locale: 'id', turnstileToken: 'x' })
    expect(Object.keys(checkStory(story)).length === 0).toBe(contract.success)
  })

  it('take a number the way people write it', () => {
    expect(cleanStory({ ...good, contact: ' (0812) 3456.7890 ' }).contact).toBe('0812 34567890')
  })
})

describe('receiving a story', () => {
  it('sends it and shows the sent page with the contact', async () => {
    const send = arrives()
    const response = await receiveStory(post(good), 'id', send, drawn)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('/terkirim')
    expect(send.mock.calls[0]?.[0]).toMatchObject({ ...good, locale: 'id' })

    const cookie = response.headers.get('set-cookie') ?? ''
    expect(cookie).toContain('HttpOnly')
    const next = new Request('https://example.com/terkirim', {
      headers: { cookie: cookie.split(';')[0] ?? '' },
    })
    expect(readSentContact(next)).toBe('rina@contoh.id')
  })

  it('gives the same story the same key and another story another one', async () => {
    const send = arrives()
    await receiveStory(post(good), 'id', send, drawn)
    await receiveStory(post(good, 'application/json'), 'id', send, drawn)
    await receiveStory(post({ ...good, name: 'Bayu' }), 'id', send, drawn)
    const [first, second, third] = send.mock.calls.map(([, key]) => key)
    expect(second).toBe(first)
    expect(third).not.toBe(first)
  })

  it('draws the form again with every word after a mistake, and sends nothing', async () => {
    const send = arrives()
    const values = { ...good, contact: '0812-34' }
    const response = await receiveStory(post(values), 'id', send, drawn)
    expect(await response.json()).toEqual({
      values,
      errors: { contact: 'contact_number' },
      failure: null,
    })
    expect(send).not.toHaveBeenCalled()
  })

  it('answers a post without a token, as without JavaScript, and never asks hq', async () => {
    const send = arrives()
    const bare = { ...good, 'cf-turnstile-response': '' }
    const page = await receiveStory(post(bare), 'id', send, drawn)
    expect(await page.json()).toEqual({ values: good, errors: {}, failure: 'bot_check_failed' })
    const script = await receiveStory(post(bare, 'application/json'), 'id', send, drawn)
    expect(script.status).toBe(403)
    expect(ApiError.parse(await script.json()).error.code).toBe('bot_check_failed')
    expect(send).not.toHaveBeenCalled()
  })

  it.each([
    ['rate_limited', 429, 'rate_limited'],
    ['bot_check_failed', 403, 'bot_check_failed'],
    ['app_unavailable', 503, 'server'],
    ['internal', 500, 'server'],
  ] as const)('keeps every word when hq answers %s', async (code, status, failure) => {
    const send: SendStory = async () => ({ error: { code, message: 'Contoh.' } })
    const page = await receiveStory(post(good), 'id', send, drawn)
    expect(await page.json()).toEqual({ values: good, errors: {}, failure })
    const script = await receiveStory(post(good, 'application/json'), 'id', send, drawn)
    expect(script.status).toBe(status)
    expect(ApiError.parse(await script.json()).error.code).toBe(code)
  })
})
