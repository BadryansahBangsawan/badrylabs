/** The sound switch in the footer: off at first, and the browser remembers when it is on. */
import { bunyi } from './bunyi'

const KEY = 'suara'
const button = document.querySelector<HTMLButtonElement>('[data-suara]')
if (button) listen(button)

function listen(button: HTMLButtonElement) {
  let on = false
  let context: AudioContext | undefined
  let ready: Promise<void> | undefined
  try {
    on = localStorage.getItem(KEY) === '1'
  } catch {}
  const show = () => button.setAttribute('aria-pressed', String(on))
  show()

  /** Only from a tap or a key: the browser lets nothing play before that. */
  function sound(): Promise<void> {
    context ??= new AudioContext()
    if (context.state !== 'running') context.resume().catch(() => {})
    ready ??= import('./suara')
      .then(({ mulai }) => mulai(context as AudioContext))
      .catch(() => {
        // Without the samples the page stays silent; the next tap tries again.
        ready = undefined
      })
    return ready
  }

  button.addEventListener('click', async () => {
    on = !on
    show()
    try {
      if (on) localStorage.setItem(KEY, '1')
      else localStorage.removeItem(KEY)
    } catch {}
    if (!on) {
      context?.suspend()
      return
    }
    // Waking the audio takes a slow phone 100 ms and more: the switch shows its answer first.
    await new Promise((painted) => requestAnimationFrame(() => setTimeout(painted)))
    await sound()
    bunyi('sakelar')
  })

  // Turned on during an earlier visit: it starts with the first tap or key of this one.
  const wake = () => {
    if (on && context?.state !== 'running') sound()
  }
  addEventListener('pointerup', wake, { passive: true })
  addEventListener('keydown', wake)

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) context?.suspend()
    else if (on) context?.resume()
  })
}
