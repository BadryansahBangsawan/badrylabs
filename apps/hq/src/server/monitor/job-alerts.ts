/** A job of hq that fails twice in a row is told to the owner; one failed run alone is not. */
import { createDb } from '@badrylabs/db'
import { readSetting, writeSetting } from '../site'
import { raise, resolve } from './alerts'

const TITLES = {
  backup: 'Cadangan database gagal',
  snapshot: 'Ringkasan angka gagal',
  github: 'Data GitHub gagal dibaca',
  cloudflare: 'Data Cloudflare gagal dibaca',
  play: 'Data Play gagal dibaca',
}

export type WatchedJob = keyof typeof TITLES

export const isWatched = (job: string): job is WatchedJob => job in TITLES

export async function settleJob(env: Env, job: WatchedJob, ok: boolean, now: Date) {
  const setting = `job:${job}`
  const failures = ((await readSetting(env, setting)) as number | undefined) ?? 0
  const db = createDb(env.DB)
  if (ok) {
    if (failures === 0) return
    await resolve(db, now, setting)
  } else if (failures >= 1) {
    await raise(db, now, {
      key: setting,
      kind: 'job_failed',
      app: null,
      title: TITLES[job],
      detail: 'Dua kali berturut-turut gagal. Lihat log badrylabs-hq.',
    })
  }
  await writeSetting(env, setting, ok ? 0 : failures + 1)
}
