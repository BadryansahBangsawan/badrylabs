import { describe, expect, it } from 'vitest'
import { ActionRequest, ApiError, OverviewQuery, PublicStory } from '../src'

const story = {
  text: 'Aplikasi stok buat toko bangunan.',
  name: 'Rina',
  contact: 'rina@contoh.id',
  locale: 'id',
  turnstileToken: 'token',
}

describe('contact form', () => {
  it.each(['rina@contoh.id', '0812 0000 0000', '+6281200000000'])('accepts %s', (contact) => {
    expect(PublicStory.safeParse({ ...story, contact }).success).toBe(true)
  })

  it.each(['rina', '12345', 'rina@'])('refuses the contact %s', (contact) => {
    const result = PublicStory.safeParse({ ...story, contact })
    expect(result.error?.issues[0]?.path).toEqual(['contact'])
  })

  it('limits the length and needs the bot check', () => {
    expect(PublicStory.safeParse({ ...story, text: 'x'.repeat(2001) }).success).toBe(false)
    expect(PublicStory.safeParse({ ...story, turnstileToken: undefined }).success).toBe(false)
  })
})

describe('owner API', () => {
  it('asks for 30 days unless told otherwise', () => {
    expect(OverviewQuery.parse({})).toEqual({ days: 30 })
    expect(OverviewQuery.safeParse({ days: '365' }).success).toBe(false)
  })

  it('refuses an action without a fresh code', () => {
    const action = { action: 'organization.freeze', organizationId: 'org_1' }
    expect(ActionRequest.safeParse({ action, totp: '407912' }).success).toBe(true)
    expect(ActionRequest.safeParse({ action }).success).toBe(false)
  })

  it('has one error shape with known codes', () => {
    const error = { code: 'invalid_request', message: 'Isi kontaknya dulu.', field: 'contact' }
    expect(ApiError.safeParse({ error }).success).toBe(true)
    expect(ApiError.safeParse({ error: { ...error, code: 'oops' } }).success).toBe(false)
  })
})
