import type { AppDetails, AppSlug, Overview } from '@badrylabs/contract'
import { queryOptions } from '@tanstack/react-query'
import { DEFAULT_PERIOD, type Period } from '../lib/search'
import { get } from './client'

/** The servers are checked every five minutes, so asking more often brings nothing new. */
export const CHECK_INTERVAL_MS = 5 * 60_000

export function overviewQuery({ app, days = DEFAULT_PERIOD }: { app?: AppSlug; days?: Period }) {
  return queryOptions({
    queryKey: ['overview', { app: app ?? null, days }],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ days: String(days), ...(app && { app }) })
      return get<Overview>(`/api/v1/overview?${query}`, signal)
    },
    staleTime: 60_000,
    refetchInterval: CHECK_INTERVAL_MS,
  })
}

/** What takes a second read: the app itself or GitHub, and the site. The page never waits for it. */
export const detailsQuery = (app: AppSlug) =>
  queryOptions({
    queryKey: ['details', app],
    queryFn: ({ signal }) => get<AppDetails>(`/api/v1/apps/${app}/details`, signal),
    staleTime: 60_000,
    refetchInterval: CHECK_INTERVAL_MS,
  })
