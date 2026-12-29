import type { AppSlug } from '@badrylabs/contract'
import { onlineManager, useQuery } from '@tanstack/react-query'
import { useMemo, useSyncExternalStore } from 'react'
import { ApiFailure } from '../data/answer'
import { overviewQuery } from '../data/overview'
import { APPS } from '../lib/apps'
import type { Period } from '../lib/search'
import { lineOf } from '../lib/timeline'
import { AppDetail } from './app-detail'
import { AppRows } from './app-rows'
import { Headline } from './headline'
import { LoadFailed, Loading, NotReleased } from './states'
import { Timeline } from './timeline'

export const useOnline = () =>
  useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  )

export function whyNothingCame(online: boolean, error: Error | null): string {
  if (!online) return 'Kamu lagi offline.'
  // Below 500 the API knows what is wrong and says it in plain words.
  if (error instanceof ApiFailure && error.code && error.status < 500) return error.message
  return 'Server badry.labs belum menjawab.'
}

/** `aktivitas` for all apps, `satu-app` for one: the same frame and one request. */
export function Activity({ app, days }: { app?: AppSlug; days?: Period }) {
  const online = useOnline()
  const { data, dataUpdatedAt, error, isFetching, refetch } = useQuery(overviewQuery({ app, days }))

  // The same list as long as the answer is the same, so the chart does not draw itself again.
  const line = useMemo(() => (data ? lineOf(data) : []), [data])

  if (!data) {
    if (online && (isFetching || !error)) return <Loading />
    return <LoadFailed text={whyNothingCame(online, error)} onRetry={() => refetch()} />
  }

  const row = data.apps.find((candidate) => candidate.slug === app)
  if (row?.status === 'unreleased') return <NotReleased app={row.slug} />

  const stale = online ? (error ? 'failed' : null) : 'offline'
  return (
    <>
      <Headline overview={data} receivedAt={dataUpdatedAt} stale={stale} />
      <Timeline
        line={line}
        events={data.events}
        color={app && APPS[app].color}
        quiet={stale !== null}
      />
      {row && data.detail ? (
        <AppDetail overview={data} app={row} detail={data.detail} receivedAt={dataUpdatedAt} />
      ) : (
        <AppRows overview={data} receivedAt={dataUpdatedAt} />
      )}
    </>
  )
}
