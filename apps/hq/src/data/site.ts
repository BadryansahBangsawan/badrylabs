import type {
  Ok,
  Site,
  SiteDraft,
  SiteSnapshot,
  StoriesPage,
  Story,
  StoryState,
} from '@badrylabs/contract'
import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { changesOf } from '../lib/site-changes'
import type { StoryFilter } from '../lib/site-search'
import { get, write } from './client'

/** As many stories as there are apps beside them. */
export const STORIES_PER_PAGE = 5

const STALE_MS = 60_000

export const siteQuery = queryOptions({
  queryKey: ['site'],
  queryFn: ({ signal }) => get<Site>('/api/v1/site', signal),
  staleTime: STALE_MS,
})

export function storiesQuery({ show, page = 1 }: { show?: StoryFilter; page?: number }) {
  return queryOptions({
    queryKey: ['stories', 'list', { show: show ?? null, page }],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: String(STORIES_PER_PAGE),
        ...(show && { state: show }),
      })
      return get<StoriesPage>(`/api/v1/stories?${query}`, signal)
    },
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  })
}

export const storyQuery = (id: string) =>
  queryOptions({
    queryKey: ['stories', 'one', id],
    queryFn: ({ signal }) => get<Story>(`/api/v1/stories/${encodeURIComponent(id)}`, signal),
    staleTime: STALE_MS,
  })

/** A story that is on screen already needs no request when it is opened. */
export function storyFromLists(client: QueryClient, id: string): Story | undefined {
  for (const [, list] of client.getQueriesData<StoriesPage>({ queryKey: ['stories', 'list'] })) {
    const story = list?.items.find((candidate) => candidate.id === id)
    if (story) return story
  }
  return undefined
}

/** Fails at once when offline instead of waiting silently, and writes to the site one by one. */
const WRITE = { networkMode: 'always' } as const
const SITE_WRITE = { ...WRITE, scope: { id: 'site' } } as const

async function putSite(client: QueryClient, change: (site: Site) => Site) {
  // An older answer still on its way must not cover this one.
  await client.cancelQueries({ queryKey: siteQuery.queryKey })
  client.setQueryData(siteQuery.queryKey, (site) => site && change(site))
}

export function useSaveDraft() {
  const client = useQueryClient()
  return useMutation({
    ...SITE_WRITE,
    mutationFn: (draft: SiteDraft) => write<Site>('PUT', '/api/v1/site', draft),
    onSuccess: (saved) => putSite(client, () => saved),
  })
}

const afterVersion =
  (snapshot: SiteSnapshot, hasChanges: (site: Site) => boolean) =>
  (site: Site): Site => ({
    ...site,
    published: snapshot,
    // Publishing the same content twice makes no new version.
    previousVersion:
      site.published && site.published.version !== snapshot.version
        ? site.published.version
        : site.previousVersion,
    hasChanges: hasChanges(site),
  })

/** Saves `draft` first when it is not on the server yet, then publishes what the server has. */
export function usePublish() {
  const client = useQueryClient()
  return useMutation({
    ...SITE_WRITE,
    mutationFn: async (draft: SiteDraft | null) => {
      if (draft) {
        const saved = await write<Site>('PUT', '/api/v1/site', draft)
        await putSite(client, () => saved)
      }
      return write<SiteSnapshot>('POST', '/api/v1/site/publish')
    },
    onSuccess: (snapshot) =>
      putSite(
        client,
        afterVersion(snapshot, () => false),
      ),
  })
}

export function useRevert() {
  const client = useQueryClient()
  return useMutation({
    ...SITE_WRITE,
    mutationFn: () => write<SiteSnapshot>('POST', '/api/v1/site/revert'),
    onSuccess: (snapshot) =>
      putSite(
        client,
        afterVersion(snapshot, (site) => changesOf(site.draft, snapshot).length > 0),
      ),
  })
}

/** Shows the new state at once; the lists are asked again only when a story moves between them. */
export function useStoryState() {
  const client = useQueryClient()
  const show = (story: Story) => {
    client.setQueryData(storyQuery(story.id).queryKey, story)
    client.setQueriesData<StoriesPage>({ queryKey: ['stories', 'list'] }, (list) => {
      const old = list?.items.find((candidate) => candidate.id === story.id)
      if (!list || !old) return list
      return {
        ...list,
        items: list.items.map((candidate) => (candidate === old ? story : candidate)),
      }
    })
  }
  const countNew = (by: number) =>
    client.setQueriesData<StoriesPage>(
      { queryKey: ['stories', 'list'] },
      (list) => list && { ...list, newCount: Math.max(0, list.newCount + by) },
    )
  const weight = (state: StoryState) => (state === 'new' ? 1 : 0)
  return useMutation({
    ...WRITE,
    mutationFn: ({ story, state }: { story: Story; state: StoryState }) =>
      write<Story>('PATCH', `/api/v1/stories/${encodeURIComponent(story.id)}`, { state }),
    onMutate: async ({ story, state }) => {
      await client.cancelQueries({ queryKey: ['stories'] })
      show({ ...story, state })
      countNew(weight(state) - weight(story.state))
    },
    onError: (_error, { story, state }) => {
      show(story)
      countNew(weight(story.state) - weight(state))
    },
    onSettled: (_data, error, { story, state }) => {
      const moves = error !== null || state === 'archived' || story.state === 'archived'
      return client.invalidateQueries({
        queryKey: ['stories', 'list'],
        refetchType: moves ? 'active' : 'none',
      })
    },
  })
}

export function useDeleteStory() {
  const client = useQueryClient()
  return useMutation({
    ...WRITE,
    mutationFn: (id: string) => write<Ok>('DELETE', `/api/v1/stories/${encodeURIComponent(id)}`),
    onSuccess: () => client.invalidateQueries({ queryKey: ['stories', 'list'] }),
  })
}
