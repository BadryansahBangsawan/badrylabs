import type { Story } from '@badrylabs/contract'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, MailOpen, Reply, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { storyFromLists, storyQuery, useDeleteStory, useStoryState } from '../data/site'
import { useOnline, whyNothingCame } from '../lib/connection'
import { answerLink } from '../lib/story-answer'
import { Problem } from './field'
import { Modal, pillClass, Question } from './modal'
import { PanelAction } from './panel-action'
import { PanelHead } from './panel-head'
import { StoryTime } from './site-stories'
import type { Notice } from './toast'

interface Props {
  id: string
  onClose: () => void
  onNotice: (notice: Notice) => void
}

/** One story with everything that can be done with it. Opening a new one marks it read. */
export function StoryPanel({ id, onClose, onNotice }: Props) {
  const client = useQueryClient()
  const online = useOnline()
  const { data, dataUpdatedAt, error, refetch } = useQuery({
    ...storyQuery(id),
    initialData: () => storyFromLists(client, id),
  })
  return (
    <Modal
      shape="panel"
      label={data ? `Cerita dari ${data.name}` : 'Cerita'}
      onClose={onClose}
      className="flex min-h-full flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-8 md:p-7"
    >
      <PanelHead
        title="Cerita"
        subject={
          <span
            aria-hidden="true"
            className="grid size-14 place-items-center rounded-full bg-soft font-semibold text-section-large"
          >
            {data && [...data.name.trim()][0]?.toUpperCase()}
          </span>
        }
        onClose={onClose}
      />
      {data ? (
        <Content story={data} now={dataUpdatedAt} onClose={onClose} onNotice={onNotice} />
      ) : error ? (
        <div className="py-6">
          <Problem>{whyNothingCame(online, error)}</Problem>
          <button
            type="button"
            onClick={() => refetch()}
            className={`${pillClass.quiet} mt-4 w-full`}
          >
            Coba lagi
          </button>
        </div>
      ) : (
        <div role="status" aria-label="Memuat cerita" className="pt-6">
          <span className="block h-7 w-[200px] rounded-full bg-soft" />
          <span className="mt-6 block h-24 rounded-field bg-soft" />
        </div>
      )}
    </Modal>
  )
}

function Content({
  story,
  now,
  onClose,
  onNotice,
}: Omit<Props, 'id'> & { story: Story; now: number }) {
  const { mutate, mutateAsync, isError } = useStoryState()
  const remove = useDeleteStory()
  const [asking, setAsking] = useState(false)
  const answer = answerLink(story)
  const archived = story.state === 'archived'

  // Once per opening: a failed attempt leaves the story new, and that is the truth.
  const marked = useRef(false)
  useEffect(() => {
    if (story.state !== 'new' || marked.current) return
    marked.current = true
    mutate({ story, state: 'read' })
  }, [story, mutate])

  async function archive() {
    const state = archived ? 'read' : 'archived'
    onClose()
    try {
      const changed = await mutateAsync({ story, state })
      onNotice({
        text: archived ? 'Cerita balik ke daftar' : 'Cerita diarsipkan',
        undo: () =>
          mutateAsync({ story: changed, state: story.state }).catch(() =>
            onNotice({ failed: true, text: 'Nggak bisa diurungkan. Coba lagi.' }),
          ),
      })
    } catch {
      onNotice({ failed: true, text: 'Ceritanya nggak kesimpan. Coba lagi.' })
    }
  }

  async function erase() {
    try {
      await remove.mutateAsync(story.id)
      onClose()
      onNotice({ text: 'Cerita dihapus' })
    } catch {
      // The question stays open and says why.
    }
  }

  return (
    <>
      <h3 className="wrap-anywhere pt-6 font-semibold text-name leading-[33px] tracking-[-0.02em]">
        {story.name}
      </h3>
      <p className="wrap-anywhere pt-1 text-ink-second text-sm">
        {story.contact} · <StoryTime at={story.createdAt} now={now} />
        {story.state === 'answered' && ' · Sudah dijawab'}
      </p>
      <p className="wrap-anywhere whitespace-pre-wrap py-6 text-base leading-6">{story.text}</p>
      {answer && (
        <a
          href={answer.href}
          {...(answer.by === 'WhatsApp' && { target: '_blank', rel: 'noreferrer' })}
          onClick={() => story.state !== 'answered' && mutate({ story, state: 'answered' })}
          className={`${pillClass.main} shrink-0`}
        >
          <Reply aria-hidden="true" className="size-[18px]" />
          Jawab lewat {answer.by}
        </a>
      )}
      <Problem>{isError && 'Statusnya nggak kesimpan. Coba lagi.'}</Problem>
      <ul className="pt-4">
        {story.state === 'answered' && (
          <PanelAction
            Icon={MailOpen}
            label="Tandai belum dijawab"
            onClick={() => mutate({ story, state: 'read' })}
          />
        )}
        <PanelAction
          Icon={archived ? ArchiveRestore : Archive}
          label={archived ? 'Balikin dari arsip' : 'Arsipkan'}
          onClick={archive}
        />
        <PanelAction Icon={Trash2} label="Hapus cerita" danger onClick={() => setAsking(true)} />
      </ul>
      {asking && (
        <Question
          danger
          title={`Hapus cerita dari ${story.name}?`}
          go="Hapus cerita"
          busy={remove.isPending && 'Lagi dihapus'}
          error={remove.error ? 'Ceritanya belum kehapus. Coba lagi.' : undefined}
          onStay={() => {
            remove.reset()
            setAsking(false)
          }}
          onGo={erase}
        >
          Isi dan kontaknya hilang selamanya, nggak bisa dibalikin.
        </Question>
      )}
    </>
  )
}
