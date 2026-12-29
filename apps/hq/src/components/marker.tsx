import { useLayoutEffect, useRef } from 'react'

interface Place {
  left: number
  width: number
}

/**
 * The background of the chosen item in a row of choices. It lives inside that item, so the first
 * HTML is right without measuring; when the choice changes it travels from the old place to the new.
 * The row needs `isolate`, the item `relative`. `last` is the row's memory of where it was.
 */
export function Marker({
  last,
  className,
}: {
  last: React.RefObject<Place | null>
  className: string
}) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const marker = ref.current
    const item = marker?.parentElement
    if (!marker || !item) return
    const next = { left: item.offsetLeft, width: item.offsetWidth }
    const from = last.current
    last.current = next
    if (!from || from.left === next.left) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const slide = marker.animate(
      [
        { transform: `translateX(${from.left - next.left}px)`, width: `${from.width}px` },
        { transform: 'none', width: `${next.width}px` },
      ],
      {
        duration: 420,
        easing: getComputedStyle(marker).getPropertyValue('--spring') || 'ease-out',
      },
    )
    return () => slide.cancel()
  }, [last])

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`absolute inset-y-0 left-0 -z-1 w-full ${className}`}
    />
  )
}

export const useMarkerMemory = () => useRef<Place | null>(null)
