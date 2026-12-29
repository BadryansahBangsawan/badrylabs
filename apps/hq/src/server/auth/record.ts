/**
 * The two rows every change of the account leaves, as statements of the same batch as the
 * change: a line for Riwayat, and a message for the owner in the alert outbox. The message is
 * an alert that is over as it starts, so it is sent once and never shown as open.
 */

export type SecurityAction =
  | 'security.password'
  | 'security.authenticator.start'
  | 'security.authenticator'
  | 'security.recoveryCodes'
  | 'security.reset'

const MESSAGES: Record<SecurityAction, [title: string, detail: string]> = {
  'security.password': ['Kata sandi hq diganti', 'Perangkat lain sudah dikeluarkan.'],
  'security.authenticator.start': [
    'Penyiapan authenticator baru dimulai',
    'Yang lama masih berlaku sampai yang baru dikonfirmasi.',
  ],
  'security.authenticator': ['Authenticator hq diganti', 'Kode pemulihan juga baru.'],
  'security.recoveryCodes': ['Kode pemulihan baru dibuat', 'Kode yang lama tidak berlaku lagi.'],
  'security.reset': [
    'Akun hq diatur ulang',
    'Kata sandi, authenticator dan kode pemulihan baru. Semua perangkat keluar.',
  ],
}

const WARNING = 'Bukan kamu? Atur ulang akun dengan owner:create --reset.'

export interface Condition {
  sql: string
  params: (string | number)[]
}

export function recordStatements(action: SecurityAction, when: Condition, now = Date.now()) {
  const [title, detail] = MESSAGES[action]
  return [
    {
      sql: `insert into audit_log (id, at, actor, action, result) select ?, ?, 'owner', ?, 'ok' where ${when.sql}`,
      params: [crypto.randomUUID(), now, action, ...when.params],
    },
    {
      sql: `insert into alerts (id, key, kind, title, detail, opened_at, closed_at, closed_sent_at, push_closed_sent_at) select ?, ?, 'security', ?, ?, ?, ?, ?, ? where ${when.sql}`,
      params: [
        crypto.randomUUID(),
        action,
        title,
        `${detail} ${WARNING}`,
        now,
        now,
        now,
        now,
        ...when.params,
      ],
    },
  ]
}
