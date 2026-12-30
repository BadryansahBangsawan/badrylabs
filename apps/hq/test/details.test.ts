import {
  AppDetails,
  OpsEventsPage,
  OpsOrganizationDetail,
  type OpsSection,
} from '@badrylabs/contract'
import { detailSamples } from '@badrylabs/contract/samples'
import { MapPin, Pencil } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { sampleAnswer } from '../src/data/samples'
import { APP_SLUGS } from '../src/lib/apps'
import { FILTERS, readControlSearch } from '../src/lib/control-search'
import { businessNumbers, eventIcon, formatMetric, groupsOf, wordsOf } from '../src/lib/details'
import { nameDayShort } from '../src/lib/history'

const now = Date.parse('2026-12-29T12:45:00Z')
const read = async <T = unknown>(path: string, day?: string) => {
  const answer = await sampleAnswer(path, day, now)
  return { status: answer.status, json: (await answer.json()) as T }
}

describe('the sample details', () => {
  it.each([undefined, 'pertama', 'panjang', 'diam'])('%s follows the contract', async (day) => {
    for (const app of APP_SLUGS) {
      const { json } = await read(`/api/v1/apps/${app}/details`, day)
      expect(AppDetails.parse(json)).toEqual(json)
    }
  })

  it('has a business, its history by the page, and a 404', async () => {
    const path = '/api/v1/apps/catatkerja/organizations'
    const { json } = await read(`${path}/org_1`)
    expect(OpsOrganizationDetail.parse(json)).toEqual(json)
    const events = await read<OpsEventsPage>(`${path}/org_1/events?page=7&pageSize=20`)
    expect(OpsEventsPage.parse(events.json)).toEqual(events.json)
    expect(events.json.items).toHaveLength(4)
    expect((await read(`${path}/org_999`)).status).toBe(404)
  })

  it('counts the same businesses on the page of the app and in the list', async () => {
    const { json } = await read<AppDetails>('/api/v1/apps/catatkerja/details')
    const { looks } = groupsOf('catatkerja', json.sections ?? [])
    expect(looks).toHaveLength(4)
    for (const { section, metric } of looks) {
      const filter = FILTERS.usaha.find(({ name }) => name === wordsOf(section, metric).filter)
      const list = await read<{ total: number }>(
        `/api/v1/apps/catatkerja/organizations?filter=${filter?.value}`,
      )
      expect(list.json.total, metric.key).toBe(metric.value)
    }
  })
})

describe('the numbers of an app', () => {
  it('keeps what is new, in the words of the app, after what is known', () => {
    const fresh = { key: 'baru', label: 'Angka baru', value: 7, unit: 'count' as const }
    const sections: OpsSection[] = [
      { key: 'gudang', title: 'Gudang', metrics: [fresh] },
      ...(detailSamples.catatkerja.sections ?? []),
      { key: 'health', title: 'Kesehatan', metrics: [fresh] },
    ]
    const { groups, looks } = groupsOf('catatkerja', sections)
    expect(groups.map(({ title }) => title)).toEqual(['Absensi', 'Fitur yang dipakai', 'Gudang'])
    expect(groups[2]?.shape).toBe('rows')
    expect(looks.map(({ section, metric }) => wordsOf(section, metric).label)).toEqual([
      'Setup belum selesai',
      'Baru, belum pernah absen',
      'Sepi 14 hari',
      'Angka baru',
      'Berhenti absen 7 hari',
    ])
    expect(wordsOf('features', { ...fresh, key: 'constructor' }).label).toBe('Angka baru')
  })

  it('names every number of the samples shorter than the app does', () => {
    for (const app of APP_SLUGS) {
      for (const { key, metrics } of detailSamples[app].sections ?? []) {
        for (const metric of metrics.filter((each) => each.key !== 'perAccount')) {
          expect(wordsOf(key, metric).label, metric.key).not.toBe(metric.label)
        }
      }
    }
  })

  it('writes numbers the Indonesian way and no data as a dash', () => {
    expect(formatMetric({ value: null, unit: 'count' })).toBe('–')
    expect(formatMetric({ value: 0, unit: 'count' })).toBe('0')
    expect(formatMetric({ value: 3.1, unit: 'count' })).toBe('3,1')
    expect(formatMetric({ value: 12_480, unit: 'count' })).toBe('12.480')
    expect(formatMetric({ value: 62, unit: 'percent' })).toBe('62%')
    expect(formatMetric({ value: 12_582_912, unit: 'bytes' })).toBe('12,6 MB')
    expect(formatMetric({ value: 3, unit: 'days' })).toBe('3 hari')
  })

  it('shows six numbers of a business, and a new one after them', async () => {
    const { json } = await read<OpsOrganizationDetail>(
      '/api/v1/apps/catatkerja/organizations/org_1',
    )
    const labels = (sections: OpsSection[]) =>
      businessNumbers(sections).map(({ words }) => words.label)
    const six = ['Absen hari ini', 'Koreksi', 'Kasbon', 'Pekerjaan', 'Transaksi', 'Asisten AI']
    expect(labels(json.sections)).toEqual(six)
    const fresh = { key: 'x', label: 'Angka baru', value: 1, unit: 'count' as const }
    const more = [...json.sections, { key: 'lain', title: 'Lain', metrics: [fresh] }]
    expect(labels(more)).toEqual([...six, 'Angka baru'])
  })
})

describe('events', () => {
  it('takes the icon from the most telling word', () => {
    expect(eventIcon('Mengubah lokasi cabang')).toBe(MapPin)
    expect(eventIcon('Mengubah ongkos pekerjaan')).toBe(Pencil)
    expect(eventIcon('Sesuatu yang baru')).toBe(eventIcon(''))
  })

  it.each([
    ...['Mencatat pelunasan kasbon', 'Mencairkan kasbon', 'Menyetujui kasbon', 'Menolak kasbon'],
    ...['Mengganti skema gaji karyawan', 'Menghubungkan asisten AI', 'Mengubah pengaturan'],
    ...['Mengaktifkan karyawan', 'Menonaktifkan karyawan', 'Membuat akun masuk karyawan'],
    ...['Mengubah peran', 'Mengubah izin peran', 'Membuat peran', 'Mengoreksi absen'],
    ...['Menandai telat sudah dicek', 'Mengubah ongkos pekerjaan', 'Menolak pekerjaan'],
  ])('has an icon of its own for %s', (label) => {
    expect(eventIcon(label)).not.toBe(eventIcon(''))
  })

  it('names a day shortly', () => {
    expect(nameDayShort('2026-12-28', '2026-12-29')).toBe('Kemarin')
    expect(nameDayShort('2026-12-09', '2026-12-29')).toBe('9 Des')
    expect(nameDayShort('2025-12-09', '2026-12-29')).toBe('9 Des 2025')
  })
})

describe('the address of an open business', () => {
  const open = { lihat: 'usaha', buka: 'catatkerja.org_1' }
  it('holds the tab and the page of its history', () => {
    expect(readControlSearch({ ...open, tab: 'riwayat', lembar: '3' })).toMatchObject({
      tab: 'riwayat',
      lembar: 3,
    })
    expect(readControlSearch({ ...open, lembar: 3 }).lembar).toBeUndefined()
    expect(readControlSearch({ lihat: 'usaha', tab: 'riwayat' }).tab).toBeUndefined()
    expect(readControlSearch({ buka: 'catatkerja.usr_1', tab: 'riwayat' }).tab).toBeUndefined()
  })
})
