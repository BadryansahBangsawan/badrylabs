import { firstSite, type SettingsInput } from '@badrylabs/contract'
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
  contacts: firstSite.contacts,
}

export const settingRows = (db: Db, keys: string[] = []) =>
  db
    .select()
    .from(schema.settings)
    .where(inArray(schema.settings.key, ['notifications', 'contacts', ...keys]))

export function settingsOf(rows: { key: string; value: unknown }[]): SettingsInput {
  const stored = Object.fromEntries(rows.map((row) => [row.key, row.value as object]))
  return {
    notifications: { ...defaults.notifications, ...stored.notifications },
    contacts: { ...defaults.contacts, ...stored.contacts },
  }
}

export const readSettings = async (db: Db) => settingsOf(await settingRows(db))
