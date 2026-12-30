import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { ApiFailure } from '../data/answer'
import { tooOften } from './format'

export const useOnline = () =>
  useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  )

/** Below 500 the API knows what is wrong and says it in plain words. */
function said(error: unknown): string | null {
  if (!(error instanceof ApiFailure) || !error.code || error.status >= 500) return null
  return error.status === 429 ? tooOften(error.retryAfterSeconds) : error.message
}

/** The refusal of one field of a form, or null when something else is wrong. */
export const refusalOf = (error: unknown, field: string) =>
  error instanceof ApiFailure && error.field === field ? said(error) : null

export function whyNothingCame(online: boolean, error: Error | null): string {
  if (!online) return 'Kamu lagi offline.'
  return said(error) ?? 'Server badry.labs belum menjawab.'
}

/** What an app that is behind hq did not do: not set up yet, or not answering. In hq's words. */
export const appSilence = (error: unknown): string | null =>
  error instanceof ApiFailure && error.code === 'app_unavailable'
    ? error.message.replace(/\.$/, '')
    : null

/** Why a change did not happen, with what to do about it. */
export function whyNotDone(error: unknown): string {
  if (!navigator.onLine) return 'Kamu lagi offline. Sambungin internet, lalu coba lagi.'
  return said(error) ?? 'Server nggak menjawab. Coba lagi.'
}
