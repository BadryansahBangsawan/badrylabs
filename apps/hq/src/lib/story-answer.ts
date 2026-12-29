import type { Story } from '@badrylabs/contract'

export interface AnswerLink {
  by: 'WhatsApp' | 'email'
  href: string
}

/** Digits the way `wa.me` takes them: country code first. A number without one is Indonesian. */
function whatsappNumber(contact: string): string {
  const digits = contact.replace(/\D/g, '')
  if (contact.trim().startsWith('+')) return digits
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  return digits.startsWith('8') ? `62${digits}` : digits
}

/**
 * Opens WhatsApp or mail with a greeting; sending stays with the owner. A visitor typed the
 * contact, so every part of it is encoded and nothing can be added to the address.
 */
export function answerLink({ name, contact }: Pick<Story, 'name' | 'contact'>): AnswerLink | null {
  const greeting = `Halo ${name}, saya Badry dari badry.labs. Makasih udah cerita.\n\n`
  if (/^[^\s@]+@[^\s@]+$/.test(contact)) {
    const address = contact.split('@').map(encodeURIComponent).join('@')
    const subject = encodeURIComponent('Ceritamu di badry.labs')
    return {
      by: 'email',
      href: `mailto:${address}?subject=${subject}&body=${encodeURIComponent(greeting)}`,
    }
  }
  if (/^\+?[0-9][0-9 -]{7,18}$/.test(contact)) {
    return {
      by: 'WhatsApp',
      href: `https://wa.me/${whatsappNumber(contact)}?text=${encodeURIComponent(greeting)}`,
    }
  }
  return null
}
