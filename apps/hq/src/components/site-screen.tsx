import type { AppSlug, Site, SiteDraft } from '@badrylabs/contract'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { siteQuery } from '../data/site'
import { APPS } from '../lib/apps'
import { useOnline, whyNothingCame } from '../lib/connection'
import { formatCount } from '../lib/format'
import { pendingChanges } from '../lib/site-changes'
import type { SiteSearch } from '../lib/site-search'
import { type LineEvent, lineOf } from '../lib/timeline'
import { AppEditor } from './app-editor'
import { Change, Staleness } from './headline'
import { Hero, Words } from './hero'
import { PublishDialog } from './publish-dialog'
import { SiteApps } from './site-apps'
import { SiteStories } from './site-stories'
import { LoadFailed, Loading } from './states'
import { StoryPanel } from './story-panel'
import { Timeline } from './timeline'
import { type Notice, Toast } from './toast'

const eventsOf = ({ markers }: Site['visits']): LineEvent[] =>
  markers.map(({ date, source }) => ({
    id: `${source}-${date}`,
    at: date,
    date,
    ...(source === 'instagram'
      ? { kind: 'instagram', app: null, label: 'Posting Instagram' }
      : { kind: 'app', app: source, label: `Rilis ${APPS[source].name}` }),
  }))

/** `situs`: who came, what they see, and what they wrote. */
export function SiteScreen({
  app,
  edit,
  story,
  show,
  page,
}: SiteSearch & { app: AppSlug | undefined }) {
  const online = useOnline()
  const navigate = useNavigate({ from: '/situs' })
  const { data: site, dataUpdatedAt, error, isFetching, refetch } = useQuery(siteQuery)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [publishing, setPublishing] = useState<{ draft: SiteDraft | null } | null>(null)
  const closeNotice = useCallback(() => setNotice(null), [])

  const line = useMemo(
    () =>
      site
        ? lineOf({
            app: null,
            line: site.visits.line,
            days: 30,
            generatedAt: new Date(dataUpdatedAt).toISOString(),
          })
        : [],
    [site, dataUpdatedAt],
  )
  const events = useMemo(() => (site ? eventsOf(site.visits) : []), [site])
  useFocusAfterClosing(Boolean(edit || story || publishing))

  const close = useCallback(
    (ignoreBlocker = false) =>
      navigate({
        search: ({ edit: _edit, story: _story, ...rest }) => rest,
        resetScroll: false,
        replace: true,
        ignoreBlocker,
      }),
    [navigate],
  )

  if (!site) {
    if (online && (isFetching || !error)) return <Loading />
    return <LoadFailed text={whyNothingCame(online, error)} onRetry={() => refetch()} />
  }

  const stale = online ? (error ? 'failed' : null) : 'offline'
  const { thisWeek, deltaFromLastWeek } = site.visits
  const nobodyYet = line.every((day) => day.value === 0)
  const edited = site.draft.apps.find((candidate) => candidate.slug === edit)
  return (
    <>
      <Hero
        value={formatCount(thisWeek)}
        label={<Words long="orang mampir ke badry.labs minggu ini" short="mampir minggu ini" />}
      >
        {stale ? (
          <Staleness reason={stale} at={new Date(dataUpdatedAt).toISOString()} />
        ) : nobodyYet ? (
          'Belum ada yang mampir'
        ) : (
          <Change delta={deltaFromLastWeek} />
        )}
      </Hero>
      <Timeline
        line={line}
        events={events}
        label="Orang yang mampir per hari"
        quiet={stale !== null}
      />
      <div className="wide flex flex-col gap-[22px] px-5 pt-6 md:px-0 md:pt-9 lg:flex-row lg:gap-16">
        <SiteApps
          site={site}
          only={app}
          onNotice={setNotice}
          action={<VersionButton site={site} onClick={() => setPublishing({ draft: null })} />}
        />
        <SiteStories show={show} page={page} />
      </div>
      <Toast notice={notice} onClose={closeNotice} />
      {edited && (
        <AppEditor
          key={edited.slug}
          site={site}
          app={edited}
          onClose={() => close()}
          onPublish={(draft) => setPublishing({ draft })}
        />
      )}
      {story && <StoryPanel key={story} id={story} onClose={() => close()} onNotice={setNotice} />}
      {publishing && (
        <PublishDialog
          site={site}
          draft={publishing.draft}
          onPublished={() => close(true)}
          onClose={() => setPublishing(null)}
        />
      )}
    </>
  )
}

/** Says whether visitors see what is on this screen, and opens the way to change that. */
function VersionButton({ site, onClick }: { site: Site; onClick: () => void }) {
  const { length } = pendingChanges(site.draft, site.published, site.hasChanges)
  if (length === 0) {
    return site.published ? (
      <button
        type="button"
        onClick={onClick}
        className="-mr-2 h-11 truncate rounded-full px-2 text-ink-second text-sm"
      >
        Versi {site.published.version} tayang
      </button>
    ) : null
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="press h-11 shrink-0 rounded-full bg-ink px-[18px] font-semibold text-page text-sm"
    >
      Terbitkan{site.published ? ` ${length} perubahan` : ''}
    </button>
  )
}

/**
 * A dialog gives the focus back to what opened it. When that is gone (a story that moved, a button
 * of a closed panel) the focus goes to the last place on the page itself, or to the stories.
 */
function useFocusAfterClosing(open: boolean) {
  const last = useRef<Element | null>(null)
  useEffect(() => {
    const remember = ({ target }: FocusEvent) => {
      if (target instanceof Element && !target.closest('dialog')) last.current = target
    }
    document.addEventListener('focusin', remember)
    return () => document.removeEventListener('focusin', remember)
  }, [])
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open && document.activeElement === document.body) {
      const target = last.current?.isConnected ? last.current : null
      const fallback = document.getElementById('situs-stories')
      ;((target as HTMLElement | null) ?? fallback)?.focus({ preventScroll: true })
    }
    wasOpen.current = open
  }, [open])
}
