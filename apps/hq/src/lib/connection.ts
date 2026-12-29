import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { ApiFailure } from '../data/answer'

export const useOnline = () =>
  useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  )

/** Below 500 the API knows what is wrong and says it in plain words. */
const said = (error: unknown) =>
  error instanceof ApiFailure && error.code && error.status < 500 ? error.message : null

export function whyNothingCame(online: boolean, error: Error | null): string {
  if (!online) return 'Kamu lagi offline.'
  return said(error) ?? 'Server badry.labs belum menjawab.'
}

/** Why a change did not happen, with what to do about it. */
export function whyNotDone(error: unknown): string {
  if (!navigator.onLine) return 'Kamu lagi offline. Sambungin internet, lalu coba lagi.'
  return said(error) ?? 'Server nggak menjawab. Coba lagi.'
}
