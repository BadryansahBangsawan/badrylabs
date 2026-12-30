import type { AppSlug } from '@badrylabs/contract'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { detailsQuery, overviewQuery } from '../data/overview'
import { APPS, isRepoApp } from '../lib/apps'
import { useHydrated } from '../lib/clock'
import { useOnline, whyNothingCame } from '../lib/connection'
import { isReleased } from '../lib/details'
import type { Period } from '../lib/search'
import { lineOf } from '../lib/timeline'
import { AppDetail } from './app-detail'
import { AppRows } from './app-rows'
import { DetailGrid, type Details, SiteSection } from './app-sections'
import { Headline } from './headline'
import { RepoPage } from './repo-page'
import { LoadFailed, Loading, NotReleased } from './states'
import { Timeline } from './timeline'

/** `aktivitas` for all apps, `satu-app` for one: the same frame. The details of an app come beside it. */
export function Activity({ app, days }: { app?: AppSlug; days?: Period }) {
  const online = useOnline()
  const { data, dataUpdatedAt, error, isFetching, refetch } = useQuery(overviewQuery({ app, days }))
  const hydrated = useHydrated()
  const answer = useQuery({ ...detailsQuery(app ?? 'catatkerja'), enabled: app !== undefined })
  // They can come between the first HTML and the browser waking up, which has to start from the same.
  const details: Details = hydrated
    ? answer
    : { data: undefined, error: null, isFetching: true, refetch: answer.refetch }

  // The same list as long as the answer is the same, so the chart does not draw itself again.
  const line = useMemo(() => (data ? lineOf(data) : []), [data])

  if (!data) {
    if (online && (isFetching || !error)) return <Loading />
    return <LoadFailed text={whyNothingCame(online, error)} onRetry={() => refetch()} />
  }

  const row = data.apps.find((candidate) => candidate.slug === app)
  const repo = details.data?.repo
  if (row && (row.status === 'unreleased' || (repo && !isReleased(repo)))) {
    return (
      <>
        <NotReleased app={row.slug} />
        <DetailGrid>
          <SiteSection details={details.data} />
        </DetailGrid>
      </>
    )
  }

  const stale = online ? (error ? 'failed' : null) : 'offline'
  if (row && data.detail && isRepoApp(row.slug)) {
    return (
      <RepoPage
        overview={data}
        app={row}
        detail={data.detail}
        details={details}
        receivedAt={dataUpdatedAt}
        stale={stale}
      />
    )
  }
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
        <AppDetail
          overview={data}
          app={row}
          detail={data.detail}
          details={details}
          receivedAt={dataUpdatedAt}
        />
      ) : (
        <AppRows overview={data} receivedAt={dataUpdatedAt} />
      )}
    </>
  )
}
