/** An invented site and inbox that answer and change like the API. Never part of a normal build. */
import type {
  AppSlug,
  Site,
  SiteApp,
  SiteDraft,
  SiteSnapshot,
  StoriesPage,
  Story,
  StoryState,
} from '@badrylabs/contract'
import { wibDay } from '../lib/format'

const DAY_MS = 86_400_000

/** The month of the drawing, oldest day first. */
const VISITORS = [
  14, 16, 19, 16, 24, 21, 17, 16, 23, 21, 26, 24, 19, 17, 28, 31, 26, 29, 28, 24, 23, 33, 42, 38,
  35, 40, 36, 42, 47, 52,
]

const app = (
  slug: AppSlug,
  order: number,
  status: SiteApp['status'],
  title: [id: string, en: string],
  button: [id: string, en: string],
  link: string | null = null,
): SiteApp => ({
  slug,
  order,
  status,
  title: { id: title[0], en: title[1] },
  button: { id: button[0], en: button[1] },
  link,
})

const APPS: SiteApp[] = [
  app(
    'catatkerja',
    0,
    'shown',
    ['Absen masuk, gaji beres', 'Clock in, payday sorted'],
    ['catatkerja.com', 'catatkerja.com'],
    'https://catatkerja.com',
  ),
  app(
    'catatsaldo',
    1,
    'soon',
    ['Satu bola, satu transaksi', 'One ball, one transaction'],
    ['Segera di Play Store', 'Coming to Google Play'],
  ),
  app(
    'catatberkas',
    2,
    'building',
    ['Kertas masuk, PDF keluar', 'Paper in, PDF out'],
    ['Lagi dibangun', 'In the works'],
  ),
  app(
    'pairdraw',
    3,
    'shown',
    ['Gambar bareng agen AI', 'Draw together with AI agents'],
    ['Unduh untuk Mac', 'Download for Mac'],
    'https://github.com/BadryansahBangsawan/pairdraw',
  ),
  app(
    'awet',
    4,
    'soon',
    ['Batas ngecas, kamu yang tarik', 'You set the charge limit'],
    ['Segera rilis', 'Coming soon'],
  ),
]

type Draft = [name: string, text: string, contact: string, daysAgo: number, state: StoryState]

const STORIES: Draft[] = [
  ['Toko bangunan, 3 cabang', 'Butuh stok yang nyambung antar cabang.', '0812 0000 0001', 0, 'new'],
  ['Klinik gigi', 'Mau booking online sama pengingat WA.', 'klinik@contoh.id', 1, 'read'],
  ['Kafe', 'Website sama menu digital.', '+62 812 0000 0002', 3, 'answered'],
]

const LONG_STORIES: Draft[] = Array.from({ length: 128 }, (_, i) => [
  i % 2
    ? 'Paguyuban Pedagang Pasar Sentral Serui dan Sekitarnya Cabang Yapen Selatan Timur'
    : 'KoperasiSimpanPinjamSerbaUsahaNelayanKepulauanYapenTanpaSpasiSamaSekaliBiarPanjang',
  `<b>Halo</b> <script>document.title = 'jebol'</script>\n\n${'Aplikasi stok yang nyambung antar pulau. '.repeat(40)}`,
  i % 2 ? '0812 0000 0003' : 'alamat.email.yang.panjang.sekali.untuk.satu.baris@contoh-domain.id',
  i / 4,
  i < 120 ? 'new' : 'archived',
])

export interface SampleAnswer {
  status: number
  json: unknown
}

const ok = (json: unknown): SampleAnswer => ({ status: 200, json })
const fail = (status: number, code: string, message: string): SampleAnswer => ({
  status,
  json: { error: { code, message } },
})
const gone = () => fail(404, 'not_found', 'Cerita ini sudah dihapus.')

export class SampleSite {
  private draft: SiteDraft
  private versions: SiteSnapshot[] = []
  private stories: Story[]
  private readonly long: boolean
  private readonly first: boolean

  constructor(name: string | undefined, now: number) {
    this.long = name === 'panjang'
    this.first = name === 'pertama'
    this.draft = { apps: APPS }
    if (!this.first) {
      for (const daysAgo of [9, 6, 4, 2]) this.publish(APPS, now - daysAgo * DAY_MS)
    }
    if (this.long) {
      const words = 'Aplikasi absen dan gaji buat usaha kecil sampai yang cabangnya di mana-mana'
      this.draft = {
        apps: APPS.map((row) => ({
          ...row,
          title: { id: words, en: words },
          button: { id: words, en: words },
          link: `https://contoh.id/${'alamat-panjang-'.repeat(8)}`,
        })),
      }
    }
    const drafts = this.first ? [] : this.long ? LONG_STORIES : STORIES
    this.stories = drafts.map(([name, text, contact, daysAgo, state], i) => ({
      id: `sty_${i + 1}`,
      name,
      text,
      contact,
      state,
      createdAt: new Date(now - daysAgo * DAY_MS - 60_000).toISOString(),
    }))
  }

  private publish(apps: SiteApp[], now: number): SiteSnapshot {
    const snapshot: SiteSnapshot = {
      version: this.versions.length + 1,
      publishedAt: new Date(now).toISOString(),
      apps,
      contacts: { instagram: 'badry.labs', whatsapp: '6281200000000' },
      changes: [],
    }
    this.versions.push(snapshot)
    return snapshot
  }

  private site(now: number): Site {
    const date = (daysAgo: number) => wibDay(now - daysAgo * DAY_MS)
    const size = this.long ? 4143 : 1
    const published = this.versions.at(-1) ?? null
    return {
      draft: this.draft,
      published,
      previousVersion: this.versions.at(-2)?.version ?? null,
      hasChanges: JSON.stringify(published?.apps) !== JSON.stringify(this.draft.apps),
      openAlerts: this.first ? 0 : 3,
      visits: {
        thisWeek: this.first ? 0 : 318 * size,
        deltaFromLastWeek: this.first ? 0 : this.long ? -12_300 : 41,
        line: VISITORS.map((value, i) => ({
          date: date(29 - i),
          value: this.first ? 0 : value * size,
        })),
        markers: this.first
          ? []
          : [
              { date: date(22), source: 'pairdraw' },
              { date: date(8), source: 'instagram' },
              { date: date(2), source: 'catatsaldo' },
            ],
        clicks: this.first
          ? []
          : [
              { app: 'catatkerja', count: 96 * size },
              { app: 'pairdraw', count: 74 * size },
              { app: 'catatsaldo', count: 58 * size },
              { app: 'awet', count: 39 * size },
              { app: 'catatberkas', count: 21 * size },
            ],
      },
    }
  }

  private page(query: URLSearchParams): StoriesPage {
    const state = query.get('state')
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const matching = this.stories.filter((story) => !state || story.state === state)
    return {
      items: matching.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total: matching.length,
      newCount: this.stories.filter((story) => story.state === 'new').length,
    }
  }

  answer(method: string, path: string, body: unknown, now: number): SampleAnswer {
    const { pathname, searchParams } = new URL(path, 'https://contoh.invalid')
    const call = `${method} ${pathname.slice('/api/v1'.length)}`
    if (call === 'GET /site') return ok(this.site(now))
    if (call === 'PUT /site') {
      this.draft = body as SiteDraft
      return ok(this.site(now))
    }
    if (call === 'POST /site/publish') return ok(this.publish(this.draft.apps, now))
    if (call === 'POST /site/revert') {
      const previous = this.versions.at(-2)
      return previous
        ? ok(this.publish(previous.apps, now))
        : fail(409, 'conflict', 'Belum ada versi sebelumnya.')
    }
    if (call === 'GET /stories') return ok(this.page(searchParams))

    const id = pathname.split('/').at(-1)
    const story = this.stories.find((candidate) => candidate.id === id)
    if (!story) return gone()
    if (method === 'DELETE') {
      this.stories = this.stories.filter((candidate) => candidate !== story)
      return ok({ ok: true })
    }
    if (method === 'PATCH') {
      const changed = { ...story, state: (body as { state: StoryState }).state }
      this.stories = this.stories.map((candidate) => (candidate === story ? changed : candidate))
      return ok(changed)
    }
    return ok(story)
  }
}
