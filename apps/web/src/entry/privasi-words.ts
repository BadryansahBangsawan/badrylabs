import type { Locale } from '@badrylabs/contract'

interface PrivacyWords {
  title: string
  heading: string
  /** ISO day of the last change to these words, and the same day as people write it. */
  changed: { day: string; text: string }
  intro: string
  sections: { heading: string; text: string[] }[]
  remove: { heading: string; text: string[] }
  home: string
  languages: string
}

/**
 * Every sentence describes what the code does: change it together with what the site or
 * `apps/hq/src/server` stores, passes on or keeps, and set `changed`.
 */
export const privacyWords: Record<Locale, PrivacyWords> = {
  id: {
    title: 'Privasi di badry.labs',
    heading: 'Privasi',
    changed: { day: '2026-12-30', text: 'Terakhir diubah 30 Desember 2026' },
    intro:
      'badry.labs itu saya, Badryansah Bangsawan. Saya yang bikin situs ini dan saya yang tanggung jawab atas data yang masuk lewat sini.',
    sections: [
      {
        heading: 'Waktu kamu buka situs ini',
        text: [
          'Saya simpan hitungan: berapa orang yang buka tiap halaman per hari. Isinya angka aja, jadi nggak saya hapus.',
          'Biar kamu nggak kehitung dua kali, alamat IP dan jenis browsermu diubah jadi kode acak. Kode itu dihapus tiap lewat tengah malam WIB.',
          'Situs ini jalan di Cloudflare, jadi kunjunganmu lewat server mereka. Log per kunjungan saya matikan. Yang dicatat cuma kalau ada yang error di server, dan log itu hilang paling lama setelah 7 hari.',
          'Browsermu juga nyimpen tanda kalau animasi pembuka udah main. Tandanya hilang waktu tabnya ditutup. Kalau kamu nyalain suara, pilihan itu diingat sampai kamu matiin. Nggak ada iklan atau cookie pelacak.',
          'Kalau ada yang rusak waktu kamu buka, browsermu ngirim laporan: pesan error, nama skrip, halaman, dan versi situsnya. Laporan itu hilang 30 hari setelah errornya terakhir muncul. Alamat IP-mu cuma jadi kode acak buat ngebatasin jumlah laporan per jam.',
        ],
      },
      {
        heading: 'Waktu kamu klik aplikasi',
        text: [
          'Yang nambah cuma angka: aplikasi mana yang diklik hari itu, dan dari halaman mana. Siapa yang ngeklik nggak ikut disimpan di hitungan itu.',
        ],
      },
      {
        heading: 'Waktu kamu kirim cerita',
        text: [
          'Cerita, nama, dan kontakmu masuk ke database saya, bareng bahasa halaman dan jam kirimnya. Saya pakai buat balas kamu. Nggak ada hapus otomatis, jadi ceritamu ada di sana sampai saya hapus.',
          'Selama kamu nulis, drafnya cuma ada di browsermu. Draf itu hilang begitu ceritanya terkirim atau tabnya ditutup.',
          'Habis terkirim, ada satu cookie berisi kontakmu selama 10 menit, buat nunjukin ke mana saya bakal balas.',
          'Alamat IP-mu diubah jadi kode acak lagi buat ngebatasin jumlah kiriman per jam. Kode ini dihapus begitu jamnya lewat.',
        ],
      },
      {
        heading: 'Siapa lagi yang dapat datanya',
        text: [
          'Yang baca ceritamu cuma saya. Situs, database, dan cadangan hariannya ada di Cloudflare.',
          'Waktu kamu isi dan kirim formulir, Cloudflare Turnstile ngecek kamu bukan robot. Turnstile dapat alamat IP dan data browsermu, tapi nggak dapat apa yang kamu tulis.',
          'Kalau ada cerita baru, saya dikabarin lewat Telegram. Pesannya cuma berisi tautan yang hanya bisa saya buka, tanpa nama, kontak, atau ceritamu.',
          'Kalau kamu pilih Instagram atau WhatsApp, obrolannya ada di sana dan ikut aturan mereka.',
        ],
      },
    ],
    remove: {
      heading: 'Mau ceritamu dihapus?',
      text: [
        'Chat saya, sebut nama atau kontak yang kamu tulis di formulir. Saya hapus ceritanya dari database. Salinannya di cadangan harian ikut hilang paling lama 30 hari kemudian.',
      ],
    },
    home: 'badry.labs, ke beranda',
    languages: 'Bahasa',
  },
  en: {
    title: 'Privacy at badry.labs',
    heading: 'Privacy',
    changed: { day: '2026-12-30', text: 'Last changed 30 December 2026' },
    intro:
      'badry.labs is me, Badryansah Bangsawan. I built this site and I’m responsible for the data that comes in through it.',
    sections: [
      {
        heading: 'When you visit',
        text: [
          'I keep a count of how many people open each page per day. It’s only numbers, so I don’t delete it.',
          'To avoid counting you twice, your IP address and browser type are turned into a random-looking code. That code is deleted every night, just after midnight in Jakarta.',
          'The site runs on Cloudflare, so your visit passes through their servers. I turned off the log of each visit. Only server errors are logged, and those entries are gone after 7 days at most.',
          'Your browser also remembers that the opening animation has played, until you close the tab. If you turn the sound on, it remembers that until you turn it off. There are no ads and no tracking cookies.',
          'If something breaks while you’re here, your browser sends a report: the error message, script name, page and site version. It’s gone 30 days after that error was last seen. Your IP address only becomes a code to limit how many reports can be sent per hour.',
        ],
      },
      {
        heading: 'When you click an app',
        text: [
          'A number goes up: which app was clicked that day, and from which page. That count doesn’t include who clicked.',
        ],
      },
      {
        heading: 'When you send your idea',
        text: [
          'Your message, name and contact go into my database, with the page language and the time you sent it. I use them to reply to you. Nothing is deleted automatically, so your message stays there until I delete it.',
          'While you’re typing, the draft exists only in your browser. It’s gone once you send it or close the tab.',
          'After you send it, one cookie holds your contact for 10 minutes, so the next page can show where I’ll reply.',
          'Your IP address becomes a code again, this time to limit how many messages can be sent per hour. The code is deleted once that hour is over.',
        ],
      },
      {
        heading: 'Who else gets the data',
        text: [
          'I’m the only one who reads your message. The site, the database and its daily backups are stored at Cloudflare.',
          'When you fill in and send the form, Cloudflare Turnstile checks that you’re not a robot. It gets your IP address and browser data, but not what you wrote.',
          'Telegram tells me when a new message arrives. The alert only has a link that I alone can open, without your name, contact or message.',
          'If you choose Instagram or WhatsApp instead, that chat lives there, under their rules.',
        ],
      },
    ],
    remove: {
      heading: 'Want your message deleted?',
      text: [
        'Message me with the name or contact you put in the form. I’ll delete it from the database. The copies in the daily backups are gone within 30 days after that.',
      ],
    },
    home: 'badry.labs, home',
    languages: 'Language',
  },
}
