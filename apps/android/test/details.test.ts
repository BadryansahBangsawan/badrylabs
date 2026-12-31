import type { AppSlug, OpsMetric, OpsSection } from '@badrylabs/contract'
import { expect, test } from 'vitest'
import { detailSamples } from '../../../packages/contract/src/samples'
import { FILTERS } from '../../hq/src/lib/control-search'
import {
  businessNumbers,
  eventIcon,
  formatMetric,
  groupsOf,
  type MetricWords,
  withUnit,
  wordsOf,
} from '../../hq/src/lib/details'

/**
 * How the web dashboard groups and names the numbers of an app. `DetailWordsTest` of the app reads
 * the file and must say the same. Rewrite it with `vitest run apps/android -u`.
 */
const fresh: OpsMetric = { key: 'baru', label: 'Angka baru', value: 7, unit: 'count' }
/** Groups and numbers that no version of the app knows, in an order of their own. */
const unknown: OpsSection[] = [
  { key: 'gudang', title: 'Gudang', metrics: [fresh] },
  { key: 'health', title: 'Kesehatan', metrics: [fresh] },
  { key: 'features', title: 'Fitur', metrics: [fresh] },
]

/** The days of a number take most of the room and say nothing about its words. */
const withoutDays = (sections: OpsSection[] | null): OpsSection[] =>
  (sections ?? []).map((section) => ({
    ...section,
    metrics: section.metrics.map(({ series, ...metric }) => metric),
  }))

/** Lucide renamed one icon and keeps the old name beside it; the app has the old one. */
const nameOf = (Icon: MetricWords['Icon']) =>
  Icon?.displayName === 'RotateCcwClock' ? 'History' : (Icon?.displayName ?? null)

const said = ({ metric, words }: { metric: OpsMetric; words: MetricWords }) => ({
  ...{ key: metric.key, label: words.label, short: words.short ?? words.label },
  ...{ icon: nameOf(words.Icon), danger: words.danger ?? false },
  filter: FILTERS.usaha.find(({ name }) => name === words.filter)?.value ?? null,
  value: withUnit(formatMetric(metric), words.unit),
})

function pageOf(app: AppSlug, sections: OpsSection[]) {
  const { groups, looks } = groupsOf(app, sections)
  return {
    ...{ app, sections },
    groups: groups.map(({ key, title, side = null, shape, metrics }) => ({
      ...{ key, title, side, shape },
      metrics: metrics.map((metric) => said({ metric, words: wordsOf(key, metric) })),
    })),
    looks: looks.map(({ section, metric }) => said({ metric, words: wordsOf(section, metric) })),
  }
}

const NUMBERS: Pick<OpsMetric, 'value' | 'unit'>[] = [
  { value: null, unit: 'count' },
  { value: 0, unit: 'count' },
  { value: 3.1, unit: 'count' },
  { value: 12_480, unit: 'count' },
  { value: 128_450, unit: 'count' },
  { value: 62, unit: 'percent' },
  { value: 0.4, unit: 'percent' },
  { value: 12_582_912, unit: 'bytes' },
  { value: 3, unit: 'days' },
]

const EVENTS = [
  ...['Mencatat pelunasan kasbon', 'Mencairkan kasbon', 'Mengganti skema gaji karyawan'],
  ...['Menghubungkan asisten AI', 'Mengubah pengaturan', 'Mengaktifkan karyawan'],
  ...['Menonaktifkan karyawan', 'Membuat akun masuk karyawan', 'Mengubah izin peran'],
  ...['Mengoreksi absen', 'Menandai telat sudah dicek', 'Mengubah ongkos pekerjaan'],
  ...['Menolak pekerjaan', 'Mengubah lokasi cabang', 'Menambah cabang', 'Mengubah karyawan'],
  ...['Sesuatu yang baru', 'Mengabsenkan'],
]

test('the app is told how the web dashboard shows details', async () => {
  const { catatkerja, catatsaldo } = detailSamples
  const pages = [catatkerja, catatsaldo].flatMap(({ slug, sections }) => [
    pageOf(slug, withoutDays(sections)),
    pageOf(slug, [...unknown, ...withoutDays(sections)]),
  ])
  const business = [...withoutDays(catatkerja.sections), ...unknown]
  const told = {
    pages,
    business: { sections: business, numbers: businessNumbers(business).map(said) },
    numbers: NUMBERS.map((number) => ({ ...number, text: formatMetric(number) })),
    events: EVENTS.map((label) => ({ label, icon: nameOf(eventIcon(label)) })),
    filters: FILTERS.usaha.map(({ value, label, short = label, counted, fromApp = false }) => ({
      ...{ value, label, short, counted, fromApp },
    })),
  }
  await expect(`${JSON.stringify(told, null, 2)}\n`).toMatchFileSnapshot(
    '../app/src/test/resources/web-details.json',
  )
})
