/** Invented answers in the shape of the contract. Never part of a normal build. */
import type { ApiError, AppSlug, DayValue, Overview, OverviewApp } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { wibDay } from '../lib/format'
import {
  sampleAlerts,
  sampleChange,
  sampleDevices,
  sampleHistory,
  sampleSettings,
} from './care-samples'
import { SampleControl } from './samples-control'
import { SampleSite } from './samples-site'

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000

/** The month of the drawings, oldest day first. */
const MONTH = [
  17, 19, 20, 21, 20, 14, 6, 20, 22, 16, 23, 24, 15, 7, 22, 25, 26, 24, 25, 17, 8, 24, 27, 26, 28,
  24, 14, 9, 29, 31,
]
const month = (day: number) => MONTH[(((day % 30) + 30) % 30) as number] as number

export const SAMPLE_NAMES = [
  'mati',
  'pertama',
  'panjang',
  'gagal',
  'lambat',
  'tenang',
  'tanpa-play',
  'diam',
] as const

const { normal, app: single, long, error } = samples.getOverview

export function sampleOverview(
  { app, days }: { app: AppSlug | null; days: number },
  name: string | undefined,
  now: number,
): Overview {
  const at = (daysAgo: number, minutes = 0) =>
    new Date(now - daysAgo * DAY_MS - minutes * MINUTE_MS).toISOString()
  const date = (daysAgo: number) => wibDay(now - daysAgo * DAY_MS)
  const series = (value: (daysAgo: number) => number): DayValue[] =>
    Array.from({ length: days }, (_, i) => ({
      date: date(days - 1 - i),
      value: value(days - 1 - i),
    }))

  const down = name === 'mati'
  const first = name === 'pertama'
  const size = name === 'panjang' ? 4143 : 1
  const noPlay = name === 'tanpa-play'
  const kerja = (daysAgo: number) => (first ? 0 : (month(29 - daysAgo) - 1) * size)
  const saldo = (daysAgo: number) => (!first && daysAgo < 11 && daysAgo % 3 !== 2 ? 1 : 0)

  const apps = (name === 'panjang' ? long : normal).apps.map((row): OverviewApp => {
    const checkedAt = row.checkedAt && at(0, 4)
    if (row.slug === 'catatkerja') {
      return {
        ...row,
        status: down ? 'down' : 'up',
        activeThisWeek: first ? 0 : 41 * size,
        bars: series(kerja).map((day) => day.value),
        // Play is days behind.
        crashDate: date(2),
        ratingDate: date(5),
        ...(down && { responseMs: null }),
        ...(noPlay && {
          crashRate: null,
          crashDate: undefined,
          rating: null,
          ratingDate: undefined,
        }),
        ...(first && {
          responseMs: null,
          crashRate: null,
          crashDate: undefined,
          rating: null,
          ratingDate: undefined,
        }),
        checkedAt,
      }
    }
    if (row.slug === 'catatsaldo') {
      return {
        ...row,
        activeThisWeek: first ? 0 : 1,
        bars: series(saldo).map((day) => day.value),
        ...(first && { responseMs: null }),
        checkedAt,
      }
    }
    return { ...row, checkedAt }
  })

  const event = (
    kind: Overview['events'][number]['kind'],
    daysAgo: number,
    label: string,
    minutes = 0,
  ) => ({
    id: `evt_${kind}_${daysAgo}`,
    app: 'catatkerja' as const,
    kind,
    at: at(daysAgo, minutes),
    date: wibDay(now - daysAgo * DAY_MS - minutes * MINUTE_MS),
    label,
  })
  const allEvents: Overview['events'] = first
    ? []
    : [
        event('down', 20, 'Server mati 6 menit'),
        event('release', 13, 'Rilis 0.3.0'),
        event('review', 5, 'Ulasan bintang 5'),
        event('build_failed', 0, 'Build gagal', 40),
        ...(down ? [event('down', 0, 'Server mati', 4)] : []),
      ]
  if (!first && app === 'pairdraw') {
    allEvents.push({ ...event('release', 13, 'Rilis 0.22.5'), id: 'evt_pairdraw', app: 'pairdraw' })
  }
  const events = allEvents.filter((e) => !app || e.app === app)

  const row = apps.find((candidate) => candidate.slug === app)
  const users = !app || app === 'catatkerja' || app === 'catatsaldo'
  const byApp = app === 'catatsaldo' ? saldo : kerja
  const all = (daysAgo: number) => kerja(daysAgo) + (first ? 0 : 1)

  return {
    generatedAt: at(0),
    days,
    app,
    headline: {
      activeThisWeek: row ? row.activeThisWeek : first ? 0 : 41 * size + 1,
      deltaFromLastWeek:
        !users || first
          ? null
          : size > 1
            ? -12_300
            : app === null
              ? 5
              : app === 'catatkerja'
                ? 4
                : 0,
      accountsTotal: !users ? null : app === 'catatsaldo' ? 1 : first ? 0 : 59 * size,
    },
    line: users ? series(app ? byApp : all) : [],
    events,
    apps,
    detail: app && detailOf(app, name, at, date),
    openAlerts: sampleAlerts(name, now).open.length,
    sourcesOff: noPlay ? ['play'] : [],
  }
}

function detailOf(
  app: AppSlug,
  name: string | undefined,
  at: (daysAgo: number, minutes?: number) => string,
  date: (daysAgo: number) => string,
): Overview['detail'] {
  const first = name === 'pertama'
  if (app !== 'catatkerja' || first) {
    return {
      accountsTotal: null,
      newAccounts: null,
      organizationsTotal: null,
      serverErrorRate: null,
      inPlay: app === 'catatkerja' || app === 'catatsaldo',
      installs: null,
      builds:
        app === 'pairdraw' && !first
          ? [
              { name: 'Rilis Mac', ok: true, at: at(0, 120), url: 'https://github.com/' },
              { name: 'Uji aplikasi', ok: true, at: at(1), url: 'https://github.com/' },
            ]
          : [],
      topCrashes: [],
      quotas: [],
      reviews: null,
    }
  }
  const { detail } = single
  const long = name === 'panjang'
  const noPlay = name === 'tanpa-play'
  const words = 'Sudah dicoba berkali-kali di HP lama saya dan hasilnya sama saja. '
  return {
    ...detail,
    installsDate: date(5),
    anrDate: date(2),
    ...(noPlay && {
      installs: null,
      installsDate: undefined,
      anrRate: undefined,
      anrDate: undefined,
    }),
    builds: [
      { name: 'Uji aplikasi', ok: false, at: at(0, 40), url: 'https://github.com/' },
      { name: 'Deploy server', ok: true, at: at(1), url: 'https://github.com/' },
    ],
    topCrashes: noPlay
      ? []
      : [
          ...detail.topCrashes,
          {
            title: long
              ? 'java.lang.IllegalStateException · id.catatkerja.app.payroll.SlipPdfWriter.writeEveryPage'
              : 'Slip PDF tidak tersimpan',
            androidVersion: '14',
            appVersion: '0.2.5',
            people: 2,
          },
        ],
    reviews: noPlay
      ? null
      : {
          average: 4.6,
          count: 23,
          items: [
            { stars: 5, text: 'Bagus, absen jadi nggak ribet.', date: date(1), version: '0.3.0' },
            {
              stars: 4,
              text: long
                ? `<b>bukan tebal</b> ${words.repeat(5)}${'tanpaspasisamasekali'.repeat(6)}`
                : 'Absennya gampang, tapi slip gaji lama kebuka di HP saya.',
              date: date(5),
              version: '0.3.0',
            },
          ],
        },
  }
}

/** One site per kind of day, so a change stays until the page is loaded again. */
const sites = new Map<string | undefined, SampleSite>()
const controls = new Map<string | undefined, SampleControl>()

/** Answers like the API would. The cookie `contoh` picks another day than the normal one. */
export async function sampleAnswer(
  path: string,
  name: string | undefined,
  now: number,
  method = 'GET',
  body?: unknown,
): Promise<Response> {
  if (name === 'gagal') return Response.json(error satisfies ApiError, { status: 500 })
  if (name === 'lambat') await new Promise((resolve) => setTimeout(resolve, 3000))
  const { pathname, searchParams: query } = new URL(path, 'https://contoh.invalid')
  if (/^\/api\/v1\/(site|stories)\b/.test(pathname)) {
    const site = sites.get(name) ?? new SampleSite(name, now)
    sites.set(name, site)
    const { status, json } = site.answer(method, path, body, now)
    return Response.json(json, { status })
  }
  const control = controls.get(name) ?? new SampleControl(name, now)
  controls.set(name, control)
  const answered = control.answer(method, path, body)
  if (answered) return Response.json(answered.json, { status: answered.status })
  if (method !== 'GET') return sampleChange(pathname, body as object | undefined)
  if (pathname === '/api/v1/alerts') return Response.json(sampleAlerts(name, now))
  if (pathname === '/api/v1/history') return Response.json(sampleHistory(query, name, now))
  if (pathname === '/api/v1/settings') return Response.json(sampleSettings(name, now))
  if (pathname === '/api/v1/sessions') return Response.json(sampleDevices(name, now))
  const app = query.get('app') as AppSlug | null
  return Response.json(sampleOverview({ app, days: Number(query.get('days')) }, name, now))
}
