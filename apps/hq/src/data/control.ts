import type {
  ActionRequest,
  HistoryPage,
  OpsAccountsPage,
  OpsAction,
  OpsActionResult,
  OpsAppSlug,
  OpsAudience,
  OpsEventsPage,
  OpsOrganizationDetail,
  OpsOrganizationsPage,
} from '@badrylabs/contract'
import {
  infiniteQueryOptions,
  keepPreviousData,
  type QueryClient,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { type ListInput, ROWS_PER_PAGE, type RowsPage, rowAfter } from '../lib/control-rows'
import { AUDIENCES, type AudienceName, FILTERS, type Kind, SEARCH_MAX } from '../lib/control-search'
import { get, write } from './client'

const STALE_MS = 30_000

const pathOf = (kind: Kind) => (kind === 'usaha' ? 'organizations' : 'accounts')

const readRows = (
  { app, kind, saring, cari, usaha, page = 1, pageSize = ROWS_PER_PAGE }: ListInput,
  signal: AbortSignal,
): Promise<RowsPage> => {
  const query = new URLSearchParams({
    ...(cari && { q: cari }),
    ...(saring && { filter: FILTERS[kind].find(({ name }) => name === saring)?.value ?? 'all' }),
    ...(usaha && { organizationId: usaha }),
    page: String(page),
    pageSize: String(pageSize),
  })
  return get<OpsAccountsPage | OpsOrganizationsPage>(
    `/api/v1/apps/${app}/${pathOf(kind)}?${query}`,
    signal,
  )
}

/** Names and addresses: in memory only, never in the browser's storage. */
export const rowsQuery = (input: ListInput) =>
  queryOptions({
    queryKey: ['control', input.app, pathOf(input.kind), input],
    queryFn: ({ signal }) => readRows(input, signal),
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  })

/**
 * One row by its id, for when the list on screen does not hold it. The API has no read of one
 * row: a hundred are looked through, by name when it is known. No row left means it is gone.
 */
export const oneRowQuery = (app: OpsAppSlug, kind: Kind, id: string, name?: string) =>
  queryOptions({
    queryKey: ['control', app, pathOf(kind), 'one', id],
    queryFn: async ({ signal }): Promise<RowsPage> => {
      const cari = name?.trim().slice(0, SEARCH_MAX)
      const page = await readRows({ app, kind, cari, pageSize: 100 }, signal)
      return { ...page, items: page.items.filter((row) => row.id === id) }
    },
    staleTime: STALE_MS,
  })

/** Everything about one business: a second read, so the panel shows what the list has first. */
export const businessQuery = (app: OpsAppSlug, id: string) =>
  queryOptions({
    queryKey: ['control', app, 'business', id],
    queryFn: ({ signal }) =>
      get<OpsOrganizationDetail>(
        `/api/v1/apps/${app}/organizations/${encodeURIComponent(id)}`,
        signal,
      ),
    staleTime: STALE_MS,
  })

export const eventsQuery = (app: OpsAppSlug, id: string, page: number) =>
  queryOptions({
    queryKey: ['control', app, 'events', id, page],
    queryFn: ({ signal }) =>
      get<OpsEventsPage>(
        `/api/v1/apps/${app}/organizations/${encodeURIComponent(id)}/events?page=${page}&pageSize=${ROWS_PER_PAGE}`,
        signal,
      ),
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  })

/** The only app with an inbox for now. */
export const ANNOUNCES = 'catatkerja' satisfies OpsAppSlug

export const audienceQuery = (untuk: AudienceName | undefined, usaha: string | undefined) =>
  queryOptions({
    queryKey: ['control', ANNOUNCES, 'audience', { untuk: untuk ?? null, usaha: usaha ?? null }],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({
        audience: untuk ? AUDIENCES[untuk] : 'all',
        ...(usaha && { organizationId: usaha }),
      })
      return get<OpsAudience>(`/api/v1/apps/${ANNOUNCES}/audience?${query}`, signal)
    },
    staleTime: STALE_MS,
  })

/** Under `history`, so whatever refreshes the log refreshes this too. */
export const announcementsQuery = infiniteQueryOptions({
  queryKey: ['history', { announcements: ANNOUNCES }],
  queryFn: ({ pageParam, signal }) => {
    const query = new URLSearchParams({
      app: ANNOUNCES,
      action: 'announcement.send',
      page: String(pageParam),
      pageSize: '5',
    })
    return get<HistoryPage>(`/api/v1/history?${query}`, signal)
  },
  initialPageParam: 1,
  getNextPageParam: ({ page, pageSize, total }) => (page * pageSize < total ? page + 1 : null),
  staleTime: 60_000,
  refetchOnWindowFocus: false,
})

async function showOutcome(client: QueryClient, app: OpsAppSlug, action: OpsAction) {
  // An older answer still on its way must not cover this one.
  await client.cancelQueries({ queryKey: ['control', app] })
  client.setQueriesData<OpsOrganizationDetail>(
    { queryKey: ['control', app, 'business'] },
    // A deleted one is gone with its panel.
    (business) => business && ((rowAfter(business, action) as OpsOrganizationDetail) ?? business),
  )
  client.setQueriesData<RowsPage>({ queryKey: ['control', app] }, (page) => {
    if (!page?.counts) return page
    const items = page.items.map((row) => rowAfter(row, action)).filter((row) => row !== null)
    return { ...page, items, total: page.total - (page.items.length - items.length) }
  })
}

/** Longer than hq itself waits for the app: checking the name, then the action. */
const ACTION_TIMEOUT_MS = 45_000

/**
 * One action on an app. `key` belongs to the opened dialog: however often it is sent, the app does
 * it once. The rows show the outcome at once and are then asked again, also after no answer.
 */
export function useAction(app: OpsAppSlug) {
  const client = useQueryClient()
  return useMutation({
    networkMode: 'always',
    // It holds a code and a name, so it leaves the memory with the dialog.
    gcTime: 0,
    mutationFn: ({ key, ...request }: ActionRequest & { key: string }) =>
      write<OpsActionResult>('POST', `/api/v1/apps/${app}/actions`, request, {
        key,
        timeoutMs: ACTION_TIMEOUT_MS,
      }),
    onSuccess: (_done, { action }) => showOutcome(client, app, action),
    onSettled: () => {
      for (const queryKey of [['control', app], ['history'], ['overview'], ['details']]) {
        client.invalidateQueries({ queryKey })
      }
    },
  })
}
