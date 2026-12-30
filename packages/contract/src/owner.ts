import { z } from 'zod'
import { AppSlug, count, instant, named, page, pageSize } from './common'
import { AppCheck } from './overview'
import { Contacts } from './site'

export const Alert = named(
  'Alert',
  z.object({
    id: z.string().min(1),
    /** One open alert per key, e.g. `down:catatkerja`. */
    key: z.string().min(1),
    kind: z.enum([
      'server_down',
      'errors_up',
      'quota',
      'build_failed',
      /** A job of hq itself keeps failing: backup, snapshot or a source it reads. */
      'job_failed',
      'quiet_organizations',
      'low_review',
    ]),
    level: z.enum(['danger', 'info']),
    app: AppSlug.nullable(),
    title: z.string(),
    detail: z.string(),
    openedAt: instant,
    closedAt: instant.nullable(),
  }),
)
export type Alert = z.infer<typeof Alert>

export const Alerts = named('Alerts', z.object({ open: z.array(Alert), closed: z.array(Alert) }))
export type Alerts = z.infer<typeof Alerts>

/** `HH:MM` in WIB. */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

export const SettingsInput = named(
  'SettingsInput',
  z.object({
    notifications: z.object({
      serverDown: z.boolean(),
      errorsUp: z.boolean(),
      quota: z.boolean(),
      lowReview: z.boolean(),
      newStory: z.boolean(),
      quietHours: z.object({ from: clock, to: clock }).nullable(),
    }),
    contacts: Contacts,
  }),
)
export type SettingsInput = z.infer<typeof SettingsInput>

export const SecurityStatus = named(
  'SecurityStatus',
  z.object({ totpEnabled: z.boolean(), recoveryCodesLeft: count }),
)
export type SecurityStatus = z.infer<typeof SecurityStatus>

/** Everything `pengaturan` shows, in one answer. */
export const Settings = named(
  'Settings',
  SettingsInput.extend({
    telegramConnected: z.boolean(),
    apps: z.array(AppCheck),
    /** `devices` counts the sessions that are still valid. */
    security: SecurityStatus.extend({ devices: count }),
    openAlerts: count,
  }),
)
export type Settings = z.infer<typeof Settings>

export const DeviceRegistration = named(
  'DeviceRegistration',
  z.object({
    fcmToken: z.string().min(1).max(4096),
    name: z.string().max(80).optional(),
    appVersion: z.string().max(20),
  }),
)
export type DeviceRegistration = z.infer<typeof DeviceRegistration>

export const DeviceRemoval = named('DeviceRemoval', DeviceRegistration.pick({ fcmToken: true }))
export type DeviceRemoval = z.infer<typeof DeviceRemoval>

/** A browser or phone that is signed in. Its `id` names it; the session token is never sent. */
export const SignedInDevice = named(
  'SignedInDevice',
  z.object({
    id: z.string().min(1),
    /** True for the device that is asking. */
    current: z.boolean(),
    userAgent: z.string().nullable(),
    signedInAt: instant,
    /** Refreshed at most once a day while the device is used. */
    lastSeenAt: instant,
    expiresAt: instant,
  }),
)
export type SignedInDevice = z.infer<typeof SignedInDevice>

export const SignedInDevices = named(
  'SignedInDevices',
  z.object({ items: z.array(SignedInDevice) }),
)
export type SignedInDevices = z.infer<typeof SignedInDevices>

/** For the outside check: when the jobs of hq last ran. */
export const Heartbeat = named(
  'Heartbeat',
  z.object({ lastRunAt: instant.nullable(), ageSeconds: count.nullable() }),
)
export type Heartbeat = z.infer<typeof Heartbeat>

export const HistoryActor = named('HistoryActor', z.enum(['owner', 'system']))
export type HistoryActor = z.infer<typeof HistoryActor>

export const HistoryQuery = z.object({
  app: AppSlug.optional(),
  actor: HistoryActor.optional(),
  /** Only the announcements that were sent or tried. */
  action: z.literal('announcement.send').optional(),
  page,
  pageSize,
})
export type HistoryQuery = z.infer<typeof HistoryQuery>

/** A row of the audit log, or an event the system noticed. */
export const HistoryItem = named(
  'HistoryItem',
  z.object({
    id: z.string().min(1),
    source: z.enum(['audit', 'event']),
    at: instant,
    actor: HistoryActor,
    /** An audit action such as `settings.save`, or the kind of an event. */
    action: z.string(),
    app: AppSlug.nullable(),
    target: z.string().nullable(),
    result: z.enum(['pending', 'ok', 'failed']).nullable(),
    label: z.string().nullable(),
    /** Only on `announcement.send`. `recipients` is `null` until the app has said how many. */
    announcement: z.object({ title: z.string(), recipients: count.nullable() }).optional(),
  }),
)
export type HistoryItem = z.infer<typeof HistoryItem>

export const HistoryPage = named(
  'HistoryPage',
  z.object({
    items: z.array(HistoryItem),
    page: z.int().min(1),
    pageSize: z.int().min(1),
    total: count,
    /** Rows of the running month in WIB, under the same filters. */
    thisMonth: count,
    openAlerts: count,
  }),
)
export type HistoryPage = z.infer<typeof HistoryPage>

const password = z.string().min(1).max(128)
const totp = z.string().regex(/^\d{6}$/)

/** Ends every other session. */
export const PasswordChange = named(
  'PasswordChange',
  z.object({ currentPassword: password, newPassword: z.string().min(12).max(128), totp }),
)
export type PasswordChange = z.infer<typeof PasswordChange>

export const PasswordCheck = named('PasswordCheck', z.object({ password, totp }))
export type PasswordCheck = z.infer<typeof PasswordCheck>

/** Exactly one of `totp` and `recoveryCode`: the second for an owner without the phone. */
export const AuthenticatorStart = named(
  'AuthenticatorStart',
  z
    .object({ password, totp: totp.optional(), recoveryCode: z.string().max(40).optional() })
    .refine((v) => (v.totp === undefined) !== (v.recoveryCode === undefined), { path: ['totp'] }),
)
export type AuthenticatorStart = z.infer<typeof AuthenticatorStart>

/** The new `otpauth:` address. The old authenticator works until the new one is confirmed. */
export const AuthenticatorSetup = named('AuthenticatorSetup', z.object({ totpUri: z.string() }))
export type AuthenticatorSetup = z.infer<typeof AuthenticatorSetup>

/** A code of the new authenticator. */
export const AuthenticatorCheck = named('AuthenticatorCheck', z.object({ totp }))
export type AuthenticatorCheck = z.infer<typeof AuthenticatorCheck>

/** Answered once; the earlier codes stop working. */
export const RecoveryCodes = named(
  'RecoveryCodes',
  z.object({ recoveryCodes: z.array(z.string()) }),
)
export type RecoveryCodes = z.infer<typeof RecoveryCodes>
