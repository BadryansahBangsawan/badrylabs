import type { SiteSnapshot } from './site'

/**
 * What the site shows, and the draft the owner starts from, until the first Terbitkan. The words
 * are those of the approved drawings.
 */
export const firstSite: SiteSnapshot = {
  version: 1,
  publishedAt: '2026-12-29T00:00:00Z',
  apps: [
    {
      slug: 'catatkerja',
      order: 0,
      status: 'shown',
      title: { id: 'Absen masuk, gaji beres', en: 'Clock in, get paid right' },
      button: { id: 'catatkerja.com', en: 'catatkerja.com' },
      link: 'https://catatkerja.com',
    },
    {
      slug: 'catatsaldo',
      order: 1,
      status: 'soon',
      title: { id: 'Satu bola, satu transaksi', en: 'One ball, one transaction' },
      button: { id: 'Segera di Play Store', en: 'Soon on Google Play' },
      link: null,
    },
    {
      slug: 'catatberkas',
      order: 2,
      status: 'building',
      title: { id: 'Kertas masuk, PDF keluar', en: 'Paper in, PDF out' },
      button: { id: 'Lagi dibangun', en: 'In the works' },
      link: null,
    },
    {
      slug: 'pairdraw',
      order: 3,
      status: 'shown',
      title: { id: 'Gambar bareng agen AI', en: 'Design with AI agents' },
      button: { id: 'Unduh untuk Mac', en: 'Download for Mac' },
      link: 'https://github.com/BadryansahBangsawan/pairdraw/releases/latest',
    },
    {
      slug: 'awet',
      order: 4,
      status: 'soon',
      title: { id: 'Batas ngecas, kamu yang tarik', en: 'You pull the charge limit' },
      button: { id: 'Segera rilis', en: 'Coming soon' },
      link: null,
    },
  ],
  contacts: { instagram: 'badry.labs', whatsapp: '6285244304050' },
  changes: [],
}
