/**
 * A loop for what goes on after the ball has stopped: water, a cursor, the jar. `step` gets the
 * seconds since the last frame and says whether anything still moves; when not, no frame is asked
 * for until the returned function is called again.
 */
export function putar(step: (dt: number) => boolean): () => void {
  let frame = 0
  let last = 0
  const tick = (now: number) => {
    frame = 0
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60
    last = now
    if (step(dt)) frame = requestAnimationFrame(tick)
    else last = 0
  }
  return () => {
    if (!frame) frame = requestAnimationFrame(tick)
  }
}
