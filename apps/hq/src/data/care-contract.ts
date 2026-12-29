/**
 * Shapes of the calls behind Peringatan, Riwayat and Pengaturan that `@badrylabs/contract` does
 * not have on this branch. Names and fields are those of the branches that build them; what no
 * branch has yet is marked `Proposed` and optional where a screen can do without it.
 */
import type { AppSlug, OverviewApp, Settings } from '@badrylabs/contract'

export type HistoryActor = 'owner' | 'system'

export interface HistoryItem {
  id: string
  source: 'audit' | 'event'
  at: string
  actor: HistoryActor
  /** An audit action such as `settings.save`, or the kind of an event. */
  action: string
  app: AppSlug | null
  target: string | null
  result: 'pending' | 'ok' | 'failed' | null
  label: string | null
}

export interface HistoryPage {
  items: HistoryItem[]
  page: number
  pageSize: number
  total: number
  /** Proposed: rows of this calendar month in WIB, under the same filters. */
  thisMonth?: number
}

export interface SignedInDevice {
  id: string
  /** True for the device that is asking. */
  current: boolean
  userAgent: string | null
  signedInAt: string
  lastSeenAt: string
  expiresAt: string
}

export interface SignedInDevices {
  items: SignedInDevice[]
}

export type AppCheck = Pick<OverviewApp, 'slug' | 'status' | 'checkedAt'>

/** `GET /api/v1/settings`. The two extra parts are proposed, so the screen needs one request. */
export interface SettingsAnswer extends Settings {
  apps?: AppCheck[]
  security?: { totpEnabled: boolean; recoveryCodesLeft: number; devices: number }
}

/** Proposed: `POST /api/v1/security/password`. Signs out every other device. */
export interface PasswordChange {
  currentPassword: string
  newPassword: string
}

/** Proposed: `POST /api/v1/security/authenticator` and `POST /api/v1/security/recovery-codes`. */
export interface PasswordCheck {
  password: string
}

/** The old authenticator must keep working until `POST /api/v1/security/authenticator/verify`. */
export interface AuthenticatorSetup {
  totpUri: string
}

export interface AuthenticatorCheck {
  totp: string
}

export interface RecoveryCodes {
  recoveryCodes: string[]
}
