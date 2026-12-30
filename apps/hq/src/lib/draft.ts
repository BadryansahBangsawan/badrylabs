/** The announcement being written, kept in this tab until it is sent. It names nobody by itself. */
export interface Draft {
  title: string
  body: string
  /** Sent without an answer: the same words go out under the same key again, so never twice. */
  sent?: { key: string; audience: string } | undefined
}

export const EMPTY: Draft = { title: '', body: '' }

/** Words for one business are never offered to everybody. */
const nameOf = (usaha: string | undefined) => `pengumuman:${usaha ?? 'semua'}`

export function readDraft(usaha: string | undefined): Draft {
  try {
    const { title, body, sent } = JSON.parse(sessionStorage.getItem(nameOf(usaha)) ?? '{}')
    return {
      title: typeof title === 'string' ? title : '',
      body: typeof body === 'string' ? body : '',
      ...(typeof sent?.key === 'string' && { sent }),
    }
  } catch {
    return EMPTY
  }
}

export function keepDraft(usaha: string | undefined, draft: Draft) {
  try {
    if (draft.title || draft.body) sessionStorage.setItem(nameOf(usaha), JSON.stringify(draft))
    else sessionStorage.removeItem(nameOf(usaha))
  } catch {
    // Storage is full or off: the words stay on screen.
  }
}
