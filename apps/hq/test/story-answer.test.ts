import { describe, expect, it } from 'vitest'
import { answerLink } from '../src/lib/story-answer'

const hrefOf = (contact: string, name = 'Rina') => answerLink({ name, contact })?.href ?? ''

describe('answering a story', () => {
  it.each([
    ['0812 0000 0001', '6281200000001'],
    ['+62 812-0000-0001', '6281200000001'],
    ['81200000001', '6281200000001'],
    ['+65 8123 4567', '6581234567'],
    ['6281200000001', '6281200000001'],
  ])('%s opens WhatsApp for %s', (contact, digits) => {
    const url = new URL(hrefOf(contact))
    expect(url.origin + url.pathname).toBe(`https://wa.me/${digits}`)
    expect(url.searchParams.get('text')).toMatch(/^Halo Rina, saya Badry/)
  })

  it('opens mail with a greeting', () => {
    const url = new URL(hrefOf('rina@contoh.id'))
    expect(url.protocol + url.pathname).toBe('mailto:rina@contoh.id')
    expect(url.searchParams.get('body')).toMatch(/^Halo Rina, saya Badry/)
  })

  it('lets nobody add receivers or text through the contact or the name', () => {
    const mail = new URL(hrefOf('a?bcc=b&x=c@contoh.id', 'Rina&bcc=lain@contoh.id'))
    expect([...mail.searchParams.keys()]).toEqual(['subject', 'body'])
  })

  it('has no link for a contact that is neither', () => {
    expect(answerLink({ name: 'Rina', contact: 'javascript:alert(1)' })).toBeNull()
  })
})
