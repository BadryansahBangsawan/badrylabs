/** The words of /pairdraw, for the page and for its scripts. */
import type { Locale } from '@badrylabs/contract'

/** What Pairdraw exports to, in the order of the page. The first one it opens and saves as well. */
export const FORMAT = ['fig', 'png', 'svg', 'pdf', 'pptx', 'jsx', 'html', 'mp4'] as const

const id = {
  judul: 'Satu kanvas, dua kursor',
  kamu: 'Kamu',
  agen: 'Agen AI',
  gambar:
    'Pairdraw dengan lima layar aplikasi keuangan di kanvas, dan obrolan dengan agen di sampingnya',
  tarik: 'Tarik bingkai, agen yang ngisi',
  belumAda: 'belum ada bingkai',
  bingkai: 'bingkai',
  terisi: 'Agen selesai ngisi bingkai',
  berkas: 'Dibuka. Disimpan balik.',
  ekspor: 'Diekspor.',
  format: 'Format berkas',
  bukaSimpan: 'dibuka dan disimpan balik',
  jadi: 'diekspor',
  ketik: 'Kamu ngetik, agen yang gambar',
  perintah: 'Tulis yang mau digambar',
  kirim: 'Kirim',
  lain: 'Pilihan lain',
  digambar: 'Agen lagi gambar',
  selesai: 'Selesai digambar',
  agenLain: 'Claude Code, Codex, dan Gemini CLI bisa ikut masuk ke kanvas.',
  gratis: 'Gratis, kodenya terbuka',
  syarat: {
    mac: 'macOS 13 ke atas, Apple Silicon. Pertama kali: Privasi & Keamanan, lalu Tetap\u00a0Buka.',
    windows: 'Windows 10 ke atas. Pertama kali: Info selengkapnya, lalu Tetap\u00a0jalankan.',
    linux: 'AppImage untuk Linux 64-bit. Pertama kali: izinkan berkasnya dijalankan.',
  },
  unduhan: 'Semua unduhan',
  ujung: 'Tarik ujung kurva',
}

const en: typeof id = {
  judul: 'One canvas, two cursors',
  kamu: 'You',
  agen: 'AI agent',
  gambar:
    'Pairdraw with five screens of a money app on the canvas and the chat with the agent beside it',
  tarik: 'Drag out a frame, the agent fills it',
  belumAda: 'no frame yet',
  bingkai: 'frame',
  terisi: 'The agent filled the frame',
  berkas: 'Opens\u00a0it. Saves\u00a0it back.',
  ekspor: 'Exports it.',
  format: 'File format',
  bukaSimpan: 'opened and saved back',
  jadi: 'exported',
  ketik: 'You type, the\u00a0agents draw',
  perintah: 'Say what to draw',
  kirim: 'Send',
  lain: 'Other lines',
  digambar: 'The agents are drawing',
  selesai: 'Drawn',
  agenLain: 'Claude Code, Codex and Gemini CLI can join you on the canvas.',
  gratis: 'Free, and the code is open',
  syarat: {
    mac: 'macOS 13 or later, Apple silicon. First time: Privacy & Security, then Open\u00a0Anyway.',
    windows: 'Windows 10 or later. First time: More info, then Run\u00a0anyway.',
    linux: 'AppImage for 64-bit Linux. First time: allow the file to run as a program.',
  },
  unduhan: 'All downloads',
  ujung: 'Drag the end of the curve',
}

export const teks = { id, en }

/** The words in the language of the page the script runs on. */
export const kata = () => teks[document.documentElement.lang as Locale] ?? teks.id
