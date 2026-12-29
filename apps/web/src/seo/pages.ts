import type { AppSlug, Locale } from '@badrylabs/contract'

/** A public page that may be kept at the edge and listed for search engines. */
export interface SitePage {
  /** Indonesian path; English is the same under `/en`. */
  path: string
  app?: AppSlug
  /** Set when the route exists, per language. scripts/seo-routes.test.ts keeps it true. */
  live: Record<Locale, boolean>
  text: Record<Locale, { title: string; description: string }>
}

const none = { id: false, en: false }

/** Titles are the headlines of `design/situs.fig`. */
export const PAGES: SitePage[] = [
  {
    path: '/',
    live: { id: true, en: false },
    text: {
      id: {
        title: 'badry.labs: Satu orang, lima aplikasi',
        description: 'Website dan aplikasi buat usaha, dikerjain langsung engineer-nya.',
      },
      en: {
        title: 'badry.labs: One person, five apps',
        description: 'Websites and apps for your business, built by the engineer you talk to.',
      },
    },
  },
  {
    path: '/catatkerja',
    app: 'catatkerja',
    live: none,
    text: {
      id: {
        title: 'CatatKerja: Absen masuk, gaji beres',
        description: 'Absensi dan penggajian di web, Android, dan desktop.',
      },
      en: {
        title: 'CatatKerja: Clock in, payroll done',
        description: 'Attendance and payroll on the web, Android and desktop.',
      },
    },
  },
  {
    path: '/catatsaldo',
    app: 'catatsaldo',
    live: none,
    text: {
      id: {
        title: 'CatatSaldo: Satu bola, satu transaksi',
        description: 'Catat pengeluaran dan lihat isinya di toples. Segera di Play Store.',
      },
      en: {
        title: 'CatatSaldo: One ball, one transaction',
        description: 'Log your spending and watch it fill a jar. Coming soon to the Play Store.',
      },
    },
  },
  {
    path: '/catatberkas',
    app: 'catatberkas',
    live: none,
    text: {
      id: {
        title: 'CatatBerkas: Kertas masuk, PDF keluar',
        description: 'Foto kertasnya, dapat PDF yang rapi. Lagi dibangun.',
      },
      en: {
        title: 'CatatBerkas: Paper in, PDF out',
        description: 'Photograph the paper, get a clean PDF. Being built.',
      },
    },
  },
  {
    path: '/pairdraw',
    app: 'pairdraw',
    live: none,
    text: {
      id: {
        title: 'Pairdraw: Gambar bareng agen AI',
        description: 'Editor desain untuk Mac yang bisa dipakai bareng agen AI.',
      },
      en: {
        title: 'Pairdraw: Draw with an AI agent',
        description: 'A design editor for Mac that you share with an AI agent.',
      },
    },
  },
  {
    path: '/awet',
    app: 'awet',
    live: none,
    text: {
      id: {
        title: 'Awet: Batas ngecas, kamu yang tarik',
        description: 'Batasi pengisian baterai Mac, bersihkan disk, dan rawat SSD.',
      },
      en: {
        title: 'Awet: You set where charging stops',
        description: 'Limit how far your Mac charges, clear the disk and look after the SSD.',
      },
    },
  },
  {
    path: '/ngobrol',
    live: { id: true, en: true },
    text: {
      id: {
        title: 'Ngobrol sama badry.labs',
        description: 'Ceritain kebutuhan usahamu.',
      },
      en: {
        title: 'Talk to badry.labs',
        description: 'Tell me what your business needs.',
      },
    },
  },
  {
    path: '/privasi',
    live: none,
    text: {
      id: {
        title: 'Privasi di badry.labs',
        description: 'Apa yang disimpan situs ini, dan cara minta dihapus.',
      },
      en: {
        title: 'Privacy at badry.labs',
        description: 'What this site stores, and how to have it removed.',
      },
    },
  },
]

/** `/en/awet` is the page `/awet` in English. */
export function findPage(pathname: string): { page: SitePage; locale: Locale } | null {
  const english = pathname === '/en' || pathname.startsWith('/en/')
  const path = english ? pathname.slice(3) || '/' : pathname
  const page = PAGES.find((candidate) => candidate.path === path)
  return page ? { page, locale: english ? 'en' : 'id' } : null
}

export const localePath = (path: string, locale: Locale) =>
  locale === 'id' ? path : path === '/' ? '/en' : `/en${path}`
