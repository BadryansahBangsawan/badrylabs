import type { SettingsInput } from '@badrylabs/contract'
import { type Db, schema } from '@badrylabs/db'
import { inArray } from 'drizzle-orm'

/** What applies until the owner saves the settings for the first time. */
const defaults: SettingsInput = {
  notifications: {
    serverDown: true,
    errorsUp: true,
    quota: true,
    lowReview: true,
    newStory: true,
    quietHours: null,
  },
  contacts: { instagram: 'badry.labs', whatsapp: '6285244304050' },
}

export async function readSettings(db: Db): Promise<SettingsInput> {
  const rows = await db
    .select()
    .from(schema.settings)
    .where(inArray(schema.settings.key, ['notifications', 'contacts']))
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value as object]))
  return {
    notifications: { ...defaults.notifications, ...stored.notifications },
    contacts: { ...defaults.contacts, ...stored.contacts },
  }
}
