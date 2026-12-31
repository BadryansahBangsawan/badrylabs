import type {
  OpsAccount,
  OpsAction,
  OpsAppSlug,
  OpsOrganization,
  OpsOrganizationDetail,
} from '@badrylabs/contract'
import {
  KeyRound,
  LogOut,
  type LucideIcon,
  SlidersHorizontal,
  Snowflake,
  Store,
  Trash2,
  User,
  UserX,
} from 'lucide-react'
import { ApiFailure } from '../data/answer'
import { APPS } from './apps'
import { formatCount } from './format'

/** Everything the panel and its dialog say about one action. */
export interface ActionSpec {
  action: OpsAction
  Icon: LucideIcon
  /** On the row and on the button that does it. */
  label: string
  danger?: boolean
  title: string
  /** What will happen, in one plain line. */
  text: string
  busy: string
  /** Has to be typed first. hq checks it again. */
  typed?: { label: string; name: string }
  done: string
}

/** Its two numbers are typed in the dialog, which starts with the ones of now. */
export type LimitsAction = Extract<OpsAction, { action: 'organization.setLimits' }>

export function businessActions(
  row: OpsOrganization,
  limits?: OpsOrganizationDetail['limits'],
): ActionSpec[] {
  const organizationId = row.id
  const { name } = row
  const typed = { label: 'Ketik nama usahanya', name }
  return [
    ...(limits
      ? [
          {
            action: {
              action: 'organization.setLimits' as const,
              organizationId,
              employeeLimit: limits.employees,
              branchLimit: limits.branches,
            },
            Icon: SlidersHorizontal,
            label: 'Ubah batas',
            title: `Ubah batas ${name}`,
            text: `Sekarang ada ${formatCount(row.employees)} karyawan dan ${formatCount(row.branches)} cabang. Yang sudah ada nggak akan dikeluarkan.`,
            busy: 'Lagi disimpan',
            done: 'Batasnya sudah diubah',
          },
        ]
      : []),
    row.status === 'frozen'
      ? {
          action: { action: 'organization.activate', organizationId },
          Icon: Store,
          label: 'Aktifkan usaha',
          title: `Aktifkan ${name}?`,
          text: `${formatCount(row.employees)} karyawan bisa masuk lagi.`,
          busy: 'Lagi diaktifkan',
          done: 'Usahanya aktif lagi',
        }
      : {
          action: { action: 'organization.freeze', organizationId },
          Icon: Snowflake,
          label: 'Bekukan usaha',
          danger: true,
          title: `Bekukan ${name}?`,
          text: `${formatCount(row.employees)} karyawan nggak bisa masuk sampai kamu aktifkan lagi. Data absen dan gaji tetap ada.`,
          busy: 'Lagi dibekukan',
          typed,
          done: 'Usahanya dibekukan',
        },
    {
      action: { action: 'organization.delete', organizationId },
      Icon: Trash2,
      label: 'Hapus usaha',
      danger: true,
      title: `Hapus ${name}?`,
      text: 'Data absen, gaji, dan akun karyawannya hilang selamanya, nggak bisa dibalikin.',
      busy: 'Lagi dihapus',
      typed,
      done: `${name} dihapus`,
    },
  ]
}

/** Only what this app can do with this account, so no button is there to be refused. */
export function accountActions(app: OpsAppSlug, row: OpsAccount): ActionSpec[] {
  const accountId = row.id
  const name = row.name.trim()
  const who = name || row.email || 'akun ini'
  const typed = { label: 'Ketik namanya', name }
  const kerja = app === 'catatkerja'
  const active = row.status === 'active'
  const specs: ActionSpec[] = []
  if (active) {
    specs.push({
      action: { action: 'account.signOut', accountId },
      Icon: LogOut,
      label: 'Keluarkan dari semua perangkat',
      title: `Keluarkan ${who} dari semua perangkat?`,
      text: 'Harus masuk lagi di setiap perangkat. Akunnya tetap aktif.',
      busy: 'Lagi dikeluarkan',
      done: 'Sudah keluar dari semua perangkat',
    })
  }
  if (active && kerja && row.email) {
    specs.push({
      action: { action: 'account.sendPasswordReset', accountId },
      Icon: KeyRound,
      label: 'Kirim tautan ganti sandi',
      title: `Kirim tautan ganti sandi ke ${who}?`,
      text: `Tautannya dikirim ke ${row.email}.`,
      busy: 'Lagi dikirim',
      done: 'Tautan ganti sandi dikirim',
    })
  }
  // CatatKerja switches the membership of a business off, and deletes only who is in none.
  const member = row.organizationId !== null
  if (!active) {
    specs.push({
      action: { action: 'account.enable', accountId },
      Icon: User,
      label: 'Aktifkan akun',
      title: `Aktifkan akun ${who}?`,
      text: 'Akunnya bisa dipakai masuk lagi.',
      busy: 'Lagi diaktifkan',
      done: 'Akunnya aktif lagi',
    })
  } else if (name && (member || !kerja)) {
    specs.push({
      action: { action: 'account.disable', accountId },
      Icon: UserX,
      label: 'Nonaktifkan akun',
      danger: true,
      title: `Nonaktifkan akun ${who}?`,
      text: 'Langsung keluar dan nggak bisa masuk sampai kamu aktifkan lagi. Datanya tetap ada.',
      busy: 'Lagi dinonaktifkan',
      typed,
      done: 'Akunnya dinonaktifkan',
    })
  }
  if (name && !(kerja && member)) {
    specs.push({
      action: { action: 'account.delete', accountId },
      Icon: Trash2,
      label: 'Hapus akun',
      danger: true,
      title: `Hapus akun ${who}?`,
      text: kerja
        ? 'Akunnya hilang selamanya, nggak bisa dibalikin.'
        : 'Akun, cadangan, dan catatan bersamanya hilang selamanya, nggak bisa dibalikin.',
      busy: 'Lagi dihapus',
      typed,
      done: `Akun ${who} dihapus`,
    })
  }
  return specs
}

/** Nobody knows whether it was done: no answer, a broken one, or the same request still running. */
export const isUnknown = (error: unknown) =>
  !(error instanceof ApiFailure) ||
  error.status >= 500 ||
  (error.status === 409 && error.field === 'Idempotency-Key')

/** Every way to say no for good, with what to do about it. `null`: it can be tried again as it is. */
export function whyRefused(
  error: unknown,
  app: OpsAppSlug,
  action: OpsAction['action'],
): string | null {
  if (!(error instanceof ApiFailure) || error.status === 401) return null
  const { name } = APPS[app]
  switch (error.status) {
    case 404:
      return `Sudah nggak ada di ${name}. Daftarnya lagi dimuat ulang.`
    case 409:
      if (action === 'organization.delete') {
        return 'Usahanya masih aktif. Bekukan dulu, baru bisa dihapus.'
      }
      if (action === 'account.delete') {
        return 'Akunnya masih terdaftar di sebuah usaha. Keluarkan dari usahanya dulu.'
      }
      if (action === 'announcement.send') return 'Belum ada yang bisa menerima pengumuman ini.'
      return 'Keadaannya sudah berubah. Lihat lagi datanya sebelum mencoba lagi.'
    case 422:
      return `${name} yang sekarang jalan belum bisa ini. Perbarui servernya dulu.`
    case 429:
      // With a time it is hq that counts the codes, and the same request may go again.
      return error.retryAfterSeconds
        ? null
        : `${name} lagi membatasi permintaan. Tunggu sebentar, lalu ulangi.`
    case 403:
      return error.code === 'forbidden'
        ? `${name} nggak mengenali hq. Cek kunci penghubungnya di server.`
        : null
    default:
      return null
  }
}
