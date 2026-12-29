import { type PointerEvent, useRef, useState } from 'react'

interface Hold {
  from: number
  to: number
  startY: number
  height: number
  row: HTMLElement
}

/** Below this many pixels a press is a tap, not a drag. */
const SLOP = 4

/** Drags a row of a list whose rows have one height, by a handle in it; the others make room. */
export function useDragRows(count: number, onMove: (from: number, to: number) => void) {
  const hold = useRef<Hold | null>(null)
  const dragged = useRef(false)
  const [shown, setShown] = useState<Pick<Hold, 'from' | 'to' | 'height'> | null>(null)

  function end(commit: boolean, y = 0) {
    const held = hold.current
    hold.current = null
    if (!held) return
    held.row.style.transform = ''
    setShown(null)
    if (!dragged.current || !commit) return
    const left = y - held.startY - (held.to - held.from) * held.height
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      held.row.animate([{ transform: `translateY(${left}px)` }, { transform: 'none' }], {
        duration: 180,
        easing: 'ease-out',
      })
    }
    onMove(held.from, held.to)
  }

  return {
    /** For the click that follows every press; asking forgets it, so the next key press counts. */
    wasDragged: () => {
      const was = dragged.current
      dragged.current = false
      return was
    },
    cancel: () => end(false),
    rowClass: (place: number) => {
      if (!shown) return ''
      return shown.from === place
        ? 'z-1 bg-page'
        : 'motion-safe:transition-transform motion-safe:duration-200'
    },
    rowStyle: (place: number) => {
      // The held row follows the finger outside React.
      if (!shown || shown.from === place) return undefined
      const { from, to, height } = shown
      const by = place > from && place <= to ? -height : place < from && place >= to ? height : 0
      return { transform: `translateY(${by}px)` }
    },
    handle: (place: number) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        dragged.current = false
        const row = event.currentTarget.closest('li')
        if (event.button !== 0 || !row) return
        event.currentTarget.setPointerCapture(event.pointerId)
        const { pageY: startY } = event
        hold.current = { from: place, to: place, startY, height: row.offsetHeight, row }
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const held = hold.current
        if (!held) return
        const by = event.pageY - held.startY
        if (!dragged.current && Math.abs(by) < SLOP) return
        const to = Math.min(count - 1, Math.max(0, Math.round(held.from + by / held.height)))
        if (!dragged.current || to !== held.to) {
          setShown({ from: held.from, to, height: held.height })
        }
        dragged.current = true
        held.to = to
        held.row.style.transform = `translateY(${by}px)`
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => end(true, event.pageY),
      onPointerCancel: () => end(false),
    }),
  }
}
