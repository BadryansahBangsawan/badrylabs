import type { Locale } from '@badrylabs/contract'
import type { StoryError } from './check'

/** Why a story did not arrive although every field was right. */
export type SendFailure = 'offline' | 'rate_limited' | 'bot_check_failed' | 'server'

interface EntryWords {
  home: string
  talk: {
    title: string
    /** One entry per line on a laptop. */
    heading: string[]
    text: string
    name: string
    contact: string
    send: string
    sending: string
    privacy: string
    privacyLink: string
    close: string
    trap: string
    errors: Record<StoryError, string>
    failures: Record<SendFailure, string>
  }
  sent: { title: string; heading: string[]; reply: string; back: string }
  lost: { title: string; heading: string[]; back: string }
}

export const words: Record<Locale, EntryWords> = {
  id: {
    home: '/',
    talk: {
      title: 'Ngobrol · badry.labs',
      heading: ['Ceritain', 'idenya'],
      text: 'Mau bikin apa?',
      name: 'Nama',
      contact: 'WhatsApp atau email',
      send: 'Kirim cerita',
      sending: 'Lagi dikirim…',
      privacy: 'Cuma dipakai buat balas kamu',
      privacyLink: 'Privasi',
      close: 'Tutup',
      trap: 'Kosongin yang ini',
      errors: {
        text_short: 'Ceritain dikit lagi, minimal 10 huruf',
        text_long: 'Kepanjangan, maksimal 2.000 huruf',
        name_empty: 'Namanya belum diisi',
        name_long: 'Namanya kepanjangan, maksimal 80 huruf',
        contact_empty: 'Isi salah satu, biar bisa saya balas',
        contact_number: 'Nomornya kurang lengkap',
        contact_email: 'Emailnya kurang lengkap',
      },
      failures: {
        offline: 'Kamu lagi offline. Ceritamu aman di sini, kirim kalau udah nyambung.',
        rate_limited: 'Kebanyakan kiriman. Ceritamu masih di sini, coba lagi nanti.',
        bot_check_failed: 'Pengecekan robotnya gagal. Coba lagi, atau lewat WhatsApp aja.',
        server: 'Belum terkirim. Ceritamu masih di sini, coba lagi.',
      },
    },
    sent: {
      title: 'Ceritamu masuk · badry.labs',
      heading: ['Ceritamu', 'masuk'],
      reply: 'Saya balas ke',
      back: 'Balik ke halaman',
    },
    lost: {
      title: 'Halamannya nggak ada · badry.labs',
      heading: ['Halamannya', 'nggak ada'],
      back: 'Ke beranda',
    },
  },
  en: {
    home: '/en',
    talk: {
      title: "Let's talk · badry.labs",
      heading: ['Tell me', 'your idea'],
      text: 'What do you want to build?',
      name: 'Name',
      contact: 'WhatsApp or email',
      send: 'Send it over',
      sending: 'Sending…',
      privacy: 'Only used to reply to you',
      privacyLink: 'Privacy',
      close: 'Close',
      trap: 'Leave this one empty',
      errors: {
        text_short: 'Tell me a little more, at least 10 characters',
        text_long: 'That’s too long, 2,000 characters at most',
        name_empty: 'What’s your name?',
        name_long: 'That name is too long, 80 characters at most',
        contact_empty: 'I need one of these to reply',
        contact_number: 'That number looks incomplete',
        contact_email: 'That email looks incomplete',
      },
      failures: {
        offline: 'You’re offline. Your words are safe here, send them once you’re back.',
        rate_limited: 'Too many messages. Your words are still here, try again later.',
        bot_check_failed: 'The robot check failed. Try again, or message me on WhatsApp.',
        server: 'That didn’t go through. Your words are still here, try again.',
      },
    },
    sent: {
      title: 'Got it · badry.labs',
      heading: ['Got it,', 'thanks'],
      reply: 'I’ll reply to',
      back: 'Back to the site',
    },
    lost: {
      title: 'Page not found · badry.labs',
      heading: ['Nothing', 'lives here'],
      back: 'Go home',
    },
  },
}

export const talkPath = { id: '/ngobrol', en: '/en/ngobrol' } as const satisfies Record<
  Locale,
  string
>
export const sentPath = { id: '/terkirim', en: '/en/terkirim' } as const satisfies Record<
  Locale,
  string
>
